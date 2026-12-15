import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { recordGuidedRidePayoutLedger } from '@/lib/ledger';

async function isCurrentAdmin(userId: string) {
  const account = await pool.query("SELECT 1 FROM users WHERE id = $1 AND role = 'admin' LIMIT 1", [userId]);
  return account.rows.length > 0;
}

export async function GET(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'admin') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!(await isCurrentAdmin(auth.sub))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const result = await pool.query(
      `SELECT r.id, r.status, r.preferred_date::text AS preferred_date,
              r.group_size, r.quoted_price_npr, r.commission_percent,
              r.guide_payout_paid_at, r.guide_payout_reference,
              e.id AS event_id, e.title AS event_title, e.event_date,
              t.name AS trail_name, guide.id AS expert_user_id, guide.name AS guide_name,
              rider.name AS rider_name, rider.email AS rider_email,
              gr.rating AS participant_rating, gr.comment AS participant_review,
              gr.private_feedback AS participant_private_feedback,
              b.total_price_npr, b.status AS booking_status, p.status AS payment_status,
              ROUND(b.total_price_npr * b.platform_fee_percent)::int AS platform_fee_npr,
              (b.total_price_npr - ROUND(b.total_price_npr * b.platform_fee_percent))::int AS guide_payout_npr
       FROM guided_ride_requests r
       JOIN events e ON e.id = r.event_id
       JOIN trails t ON t.id = r.trail_id
       JOIN users guide ON guide.id = r.expert_user_id
       JOIN users rider ON rider.id = r.participant_user_id
       LEFT JOIN guided_ride_reviews gr ON gr.guided_ride_request_id = r.id
       JOIN bookings b ON b.guided_ride_request_id = r.id
       JOIN LATERAL (
         SELECT status FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
       ) p ON TRUE
       WHERE p.status = 'paid' AND r.status IN ('confirmed', 'completed')
       ORDER BY (r.guide_payout_paid_at IS NOT NULL), e.event_date DESC
       LIMIT 200`
    );
    return NextResponse.json({ payouts: result.rows }, { status: 200 });
  } catch (error) {
    console.error('Error fetching guided ride payouts:', error);
    return NextResponse.json({ error: 'Failed to fetch guided ride payouts.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth || auth.role !== 'admin') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!(await isCurrentAdmin(auth.sub))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const requestId = String(body?.request_id || '').trim();
  const reference = String(body?.payout_reference || '').trim();
  if (!requestId || !reference || reference.length > 120) {
    return NextResponse.json({ error: 'Request id and payout reference are required.' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const selected = await client.query(
      `SELECT r.id, r.status, r.guide_payout_paid_at, r.expert_user_id,
              b.id AS booking_id, b.total_price_npr, b.platform_fee_percent,
              e.event_date,
              p.status AS payment_status
       FROM guided_ride_requests r
       JOIN events e ON e.id = r.event_id
       JOIN bookings b ON b.guided_ride_request_id = r.id
       JOIN LATERAL (
         SELECT status FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
       ) p ON TRUE
       WHERE r.id = $1
       FOR UPDATE OF r`,
      [requestId]
    );
    const payout = selected.rows[0];
    if (!payout) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Guided ride booking not found.' }, { status: 404 });
    }
    if (payout.guide_payout_paid_at) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Guide payout has already been recorded.' }, { status: 409 });
    }
    if (!['confirmed', 'completed'].includes(payout.status) || payout.payment_status !== 'paid') {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Only paid, confirmed rides can be settled.' }, { status: 409 });
    }
    if (new Date(payout.event_date).getTime() > Date.now()) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Settle the guide after the ride date.' }, { status: 409 });
    }

    const totalNpr = Number(payout.total_price_npr);
    const platformFeeNpr = Math.round(totalNpr * Number(payout.platform_fee_percent));
    const guidePayoutNpr = totalNpr - platformFeeNpr;
    await recordGuidedRidePayoutLedger(client, {
      requestId,
      transactionRef: `tx:guided-ride-payout:${requestId}`,
      expertUserId: payout.expert_user_id,
      payoutNpr: guidePayoutNpr,
    });
    await client.query(
      `UPDATE guided_ride_requests
       SET guide_payout_paid_at = NOW(), guide_payout_reference = $2,
           guide_payout_admin_user_id = $3, updated_at = NOW()
       WHERE id = $1`,
      [requestId, reference, auth.sub]
    );
    await client.query('COMMIT');
    return NextResponse.json({
      success: true,
      payout_npr: guidePayoutNpr,
      platform_fee_npr: platformFeeNpr,
      payout_reference: reference,
    }, { status: 200 });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('Error recording guided ride payout:', error);
    return NextResponse.json({ error: 'Failed to record guide payout.' }, { status: 500 });
  } finally {
    client.release();
  }
}
