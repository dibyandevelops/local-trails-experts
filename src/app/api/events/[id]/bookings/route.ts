import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { sendEmailSafe } from '@/lib/email';
import { buildBrandedEmail, getAppUrl } from '@/lib/email-templates';
import { eventParticipantCountSql } from '@/lib/event-participant-count';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ booking: null }, { status: 200 });
    }

    const { id: eventId } = await params;
    const result = await pool.query(
      `
      SELECT
        b.id, b.event_id, b.user_id, b.spots, b.total_price_npr, b.status,
        b.guided_ride_request_id, b.platform_fee_percent,
        b.refund_npr, b.refund_status, b.refunded_at, b.refund_reference,
        b.cancelled_at, b.cancellation_policy_snapshot, b.created_at,
        p.id as payment_id,
        p.provider as payment_provider,
        p.status as payment_status,
        p.transaction_uuid,
        p.gateway_status,
        p.paid_at,
        p.transaction_reference,
        p.proof_image_url,
        p.proof_submitted_at,
        p.review_note,
        p.verified_at
      FROM bookings b
      LEFT JOIN LATERAL (
        SELECT id, provider, status, transaction_uuid, gateway_status, paid_at, transaction_reference, proof_image_url, proof_submitted_at, review_note, verified_at
        FROM payments
        WHERE booking_id = b.id
        ORDER BY created_at DESC
        LIMIT 1
      ) p ON TRUE
      WHERE event_id = $1 AND user_id = $2
      LIMIT 1
      `,
      [eventId, auth.sub]
    );

    if (result.rows[0]) {
      return NextResponse.json(
        { booking: result.rows[0], legacy_joined: false },
        { status: 200 }
      );
    }

    const participantResult = await pool.query(
      `
      SELECT id
      FROM event_participants
      WHERE event_id = $1 AND participant_email = $2
      LIMIT 1
      `,
      [eventId, auth.email]
    );

    return NextResponse.json(
      { booking: null, legacy_joined: participantResult.rows.length > 0 },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error fetching event booking:', error);
    return NextResponse.json({ error: 'Failed to fetch booking' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const limited = await rateLimit(request, 'event-booking', 10, 60);
    if (limited) return limited;

    const auth = getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (auth.role !== 'participant') {
      return NextResponse.json(
        { error: 'Only participants can create bookings' },
        { status: 403 }
      );
    }

    const { id: eventId } = await params;
    const body = await request.json();
    const spots = Number(body.spots || 1);

    if (!Number.isInteger(spots) || spots < 1 || spots > 10) {
      return NextResponse.json(
        { error: 'spots must be a whole number between 1 and 10' },
        { status: 400 }
      );
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const userResult = await client.query(
        'SELECT id, name, email, role FROM users WHERE id = $1 LIMIT 1',
        [auth.sub]
      );
      const user = userResult.rows[0];
      if (!user) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const eventResult = await client.query(
        `
        SELECT id, title, event_date, max_participants, current_participants, status,
               price_npr, organizer_email
        FROM events
        WHERE id = $1
        FOR UPDATE
        LIMIT 1
        `,
        [eventId]
      );
      const event = eventResult.rows[0];
      if (!event) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Event not found' }, { status: 404 });
      }
      if (event.status === 'cancelled') {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'This event has been cancelled.' }, { status: 410 });
      }

      const eventTimestamp = new Date(event.event_date).getTime();
      if (Number.isFinite(eventTimestamp) && eventTimestamp < Date.now()) {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { error: 'This event has already ended.' },
          { status: 400 }
        );
      }

      const existing = await client.query(
        'SELECT id, status FROM bookings WHERE event_id = $1 AND user_id = $2 LIMIT 1',
        [eventId, auth.sub]
      );
      if (existing.rows.length > 0 && existing.rows[0].status !== 'cancelled') {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Booking already exists' }, { status: 409 });
      }

      const countBeforeBooking = await client.query(
        `SELECT ${eventParticipantCountSql()} AS current_participants FROM events e WHERE e.id = $1`,
        [eventId]
      );
      const remainingSlots =
        Number(event.max_participants) - Number(countBeforeBooking.rows[0]?.current_participants || 0);
      if (spots > remainingSlots) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Not enough spots available' }, { status: 400 });
      }

      const totalPrice = Number(event.price_npr || 0) * spots;
      const bookingStatus: 'pending' | 'confirmed' = totalPrice > 0 ? 'pending' : 'confirmed';

      const booking = await client.query(
        `
        INSERT INTO bookings (event_id, user_id, spots, total_price_npr, status)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (event_id, user_id)
        DO UPDATE SET
          spots = EXCLUDED.spots,
          total_price_npr = EXCLUDED.total_price_npr,
          status = EXCLUDED.status,
          cancelled_at = NULL,
          cancellation_policy_snapshot = NULL,
          refund_npr = 0
        RETURNING id, event_id, user_id, spots, total_price_npr, status,
                  refund_npr, cancelled_at, cancellation_policy_snapshot, created_at
        `,
        [eventId, auth.sub, spots, totalPrice, bookingStatus]
      );

      const countAfterBooking = await client.query(
        `SELECT ${eventParticipantCountSql()} AS current_participants FROM events e WHERE e.id = $1`,
        [eventId]
      );
      await client.query(
        'UPDATE events SET current_participants = $2 WHERE id = $1',
        [eventId, countAfterBooking.rows[0]?.current_participants || 0]
      );

      let payment = null;
      if (totalPrice > 0) {
        const qrPayload = JSON.stringify({
          booking_id: booking.rows[0].id,
          amount_npr: totalPrice,
          currency: 'NPR',
        });

        const paymentResult = await client.query(
          `
          INSERT INTO payments (booking_id, amount_npr, status, qr_payload, provider)
          VALUES ($1, $2, 'pending', $3, 'esewa')
          RETURNING *
          `,
          [booking.rows[0].id, totalPrice, qrPayload]
        );
        payment = paymentResult.rows[0];
      }

      await client.query('COMMIT');

      const participantEmail = buildBrandedEmail({
        subject: `Booking ${bookingStatus === 'confirmed' ? 'Confirmed' : 'Created'}: ${event.title}`,
        appUrl: getAppUrl(),
        headline: `Booking ${bookingStatus === 'confirmed' ? 'confirmed' : 'created'}`,
        subhead: event.title,
        greetingName: user.name || 'there',
        bodyHtml: `Your booking for <strong>${event.title}</strong> is <strong>${bookingStatus}</strong>.<br/>Total NPR: <strong>${totalPrice}</strong>.`,
        bodyText: `Your booking for ${event.title} is ${bookingStatus}. Total NPR: ${totalPrice}.`,
      });
      await sendEmailSafe({
        to: user.email,
        ...participantEmail,
        dedupeKey: `booking:create:${eventId}:${user.email}:${bookingStatus}:${spots}`,
      });

      if (event.organizer_email && event.organizer_email !== user.email) {
        const organizerEmailPayload = buildBrandedEmail({
          subject: `New booking: ${event.title}`,
          appUrl: getAppUrl(),
          headline: 'New booking received',
          subhead: event.title,
          bodyHtml: `${user.name || user.email} booked ${spots} spot(s) for <strong>${event.title}</strong>.`,
          bodyText: `${user.name || user.email} booked ${spots} spot(s) for ${event.title}.`,
        });
        await sendEmailSafe({
          to: event.organizer_email,
          ...organizerEmailPayload,
          dedupeKey: `booking:organizer:${eventId}:${event.organizer_email}:${user.email}:${spots}`,
        });
      }

      return NextResponse.json({ booking: booking.rows[0], payment }, { status: 201 });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error creating booking:', error);
    return NextResponse.json({ error: 'Failed to create booking' }, { status: 500 });
  }
}
