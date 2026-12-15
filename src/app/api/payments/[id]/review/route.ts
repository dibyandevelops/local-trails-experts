import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { sendEmailSafe } from '@/lib/email';
import { sendPushToUserIds } from '@/lib/push';
import {
  buildBookingConfirmedEmail,
  buildBrandedEmail,
  getAppUrl,
} from '@/lib/email-templates';
import {
  acquireIdempotencyLock,
  completeIdempotencyLock,
  releaseIdempotencyLock,
} from '@/lib/idempotency';
import { recordBookingPaymentLedger } from '@/lib/ledger';
import { logger } from '@/lib/logger';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: paymentId } = await params;
  let idempotencyKey = `payment:review:${paymentId}:unresolved`;

  try {
    const limited = await rateLimit(request, 'payment-review', 20, 60);
    if (limited) return limited;

    const auth = getAuthFromRequest(request);
    if (!auth || (auth.role !== 'admin' && auth.role !== 'expert')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const action = String(body?.action || '').trim(); // 'approve' | 'reject'
    const reviewNote = String(body?.review_note || '').trim();

    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json({ error: 'Invalid review action.' }, { status: 400 });
    }

    const paymentRes = await pool.query(
      `
      SELECT
        p.id, p.status, p.booking_id, p.amount_npr, p.proof_submitted_at,
        b.event_id, b.user_id AS participant_user_id, b.status AS booking_status, b.platform_fee_percent, b.guided_ride_request_id,
        e.host_user_id, e.title, e.organizer_email, e.status AS event_status,
        u.name AS participant_name, u.email AS participant_email
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      JOIN events e ON e.id = b.event_id
      JOIN users u ON u.id = b.user_id
      WHERE p.id = $1
      LIMIT 1
      `,
      [paymentId]
    );
    const payment = paymentRes.rows[0];
    if (!payment) {
      return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
    }

    const canReview =
      auth.role === 'admin' ||
      (auth.role === 'expert' && payment.host_user_id === auth.sub);
    if (!canReview) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (payment.guided_ride_request_id && payment.event_status === 'cancelled') {
      return NextResponse.json({ error: 'This guided ride was cancelled and its payment cannot be verified.' }, { status: 409 });
    }
    if (payment.status === 'paid' && action === 'reject') {
      return NextResponse.json({ error: 'A verified payment cannot be rejected.' }, { status: 409 });
    }

    // If already approved/paid, return directly
    if (payment.status === 'paid' && action === 'approve') {
      return NextResponse.json(
        { payment: { id: payment.id, status: 'paid', review_note: 'Already approved' } },
        { status: 200 }
      );
    }

    if (payment.guided_ride_request_id && (payment.status !== 'pending' || !payment.proof_submitted_at)) {
      return NextResponse.json({ error: 'The rider must submit payment proof before the guide can review it.' }, { status: 409 });
    }

    idempotencyKey = `payment:review:${paymentId}:${new Date(payment.proof_submitted_at || 0).getTime()}:${action}`;
    const lock = await acquireIdempotencyLock(idempotencyKey, 30);
    if (lock.status === 'replayed') {
      return NextResponse.json(lock.responseBody, { status: lock.responseCode });
    }

    const nextPaymentStatus = action === 'approve' ? 'paid' : 'failed';
    const nextBookingStatus = action === 'approve' ? 'confirmed' : 'pending';

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const updatedPayment = await client.query(
        `
        UPDATE payments
        SET
          status = $1,
          review_note = $2,
          verified_by_user_id = $3,
          verified_at = NOW(),
          paid_at = CASE
            WHEN $1 = 'paid' THEN COALESCE(paid_at, NOW())
            ELSE NULL
          END
        WHERE id = $4
        RETURNING id, status, review_note, verified_at, paid_at
        `,
        [nextPaymentStatus, reviewNote || null, auth.sub, paymentId]
      );

      await client.query(
        `
        UPDATE bookings
        SET status = $1
        WHERE id = $2
        `,
        [nextBookingStatus, payment.booking_id]
      );

      if (action === 'approve') {
        try {
          await recordBookingPaymentLedger(client, {
            bookingId: payment.booking_id,
            transactionRef: `tx:manual:${paymentId}`,
            amountNpr: Number(payment.amount_npr || 0),
            expertUserId: payment.host_user_id || null,
            platformFeePercent: Number(payment.platform_fee_percent ?? 0.10),
          });
        } catch (ledgerError) {
          if (payment.guided_ride_request_id) throw ledgerError;
          logger.warn('Failed recording double-entry ledger entry', { error: String(ledgerError) });
        }
        if (payment.guided_ride_request_id) {
          await client.query(
            `UPDATE guided_ride_requests SET status = 'confirmed', updated_at = NOW()
             WHERE id = $1 AND status = 'payment_pending'`,
            [payment.guided_ride_request_id]
          );
        }
      }

      await client.query('COMMIT');

      if (action === 'approve') {
        const participantEmailPayload = buildBookingConfirmedEmail({
          appUrl: getAppUrl(),
          title: payment.title,
          participantName: payment.participant_name,
          eventId: payment.event_id,
        });
        await sendEmailSafe({
          to: payment.participant_email,
          ...participantEmailPayload,
          dedupeKey: `booking:confirmed:manual:${payment.booking_id}:${payment.participant_email}`,
        });

        if (
          payment.organizer_email &&
          payment.organizer_email !== payment.participant_email
        ) {
          const organizerEmailPayload = buildBrandedEmail({
            subject: `Booking confirmed (manual review): ${payment.title}`,
            appUrl: getAppUrl(),
            headline: 'Participant payment approved',
            subhead: payment.title,
            bodyHtml: `${payment.participant_name || payment.participant_email} payment proof was approved for <strong>${payment.title}</strong>.`,
            bodyText: `${payment.participant_name || payment.participant_email} payment proof was approved for ${payment.title}.`,
          });
          await sendEmailSafe({
            to: payment.organizer_email,
            ...organizerEmailPayload,
            dedupeKey: `booking:confirmed:manual:organizer:${payment.booking_id}:${payment.organizer_email}`,
          });
        }
      }

      if (payment.guided_ride_request_id) {
        await sendPushToUserIds([payment.participant_user_id], {
          title: action === 'approve' ? 'Your guided ride is confirmed' : 'Your payment needs an update',
          body: action === 'approve'
            ? `Your guide verified payment for ${payment.title}. Your ride is confirmed.`
            : reviewNote || `Your guide could not verify payment for ${payment.title}. Please review the note and submit proof again.`,
          url: `/events/${payment.event_id}`,
        }).catch((pushError) => logger.warn('Failed to send guided ride payment review push', { error: String(pushError) }));
      }

      const responsePayload = { payment: updatedPayment.rows[0] };
      await completeIdempotencyLock(idempotencyKey, 200, responsePayload);
      return NextResponse.json(responsePayload, { status: 200 });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    await releaseIdempotencyLock(idempotencyKey);
    logger.error('Error reviewing payment proof', error, { paymentId });
    return NextResponse.json(
      { error: 'Failed to review payment proof.' },
      { status: 500 }
    );
  }
}
