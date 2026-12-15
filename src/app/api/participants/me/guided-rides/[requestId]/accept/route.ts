import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { calculateGuidedRideSplit, getGuidedRideCommissionPercent } from '@/lib/guided-ride-pricing';
import { ESEWA_ENABLED } from '@/lib/feature-flags';
import { getEsewaConfig } from '@/lib/esewa';

function toKathmanduTimestamp(date: string, time: string | null) {
  return new Date(`${date}T${time || '09:00'}:00+05:45`);
}

function expertiseForDifficulty(value: string | null) {
  if (value === 'hard') return 'advanced';
  if (value === 'medium') return 'intermediate';
  return 'beginner';
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ requestId: string }> }
) {
  const auth = getAuthFromRequest(request);
  if (!auth || auth.role !== 'participant') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!ESEWA_ENABLED || !getEsewaConfig().isConfigured) {
    return NextResponse.json({ error: 'Online payments are not available yet. Your quote is saved; please contact LocoXperts to complete the booking.' }, { status: 503 });
  }

  const { requestId } = await params;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const selected = await client.query(
      `SELECT r.*, t.name AS trail_name, t.location AS trail_location,
              t.difficulty, t.sport_type, u.name AS expert_name, u.email AS expert_email,
              u.is_verified_expert AS expert_is_verified, COALESCE(u.is_hidden, FALSE) AS expert_is_hidden,
              u.role AS expert_role, p.name AS participant_name, p.email AS participant_email, p.role AS participant_role
       FROM guided_ride_requests r
       JOIN trails t ON t.id = r.trail_id AND t.status = 'approved' AND COALESCE(t.is_hidden, FALSE) = FALSE
       JOIN users u ON u.id = r.expert_user_id
       JOIN users p ON p.id = r.participant_user_id
       WHERE r.id = $1 AND r.participant_user_id = $2 AND p.role = 'participant'
       FOR UPDATE OF r`,
      [requestId, auth.sub]
    );
    const rideRequest = selected.rows[0];
    if (!rideRequest) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Guided ride request not found.' }, { status: 404 });
    }
    if (rideRequest.status !== 'quoted' || !rideRequest.quoted_price_npr) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'This request does not have an active guide quote.' }, { status: 409 });
    }
    if (rideRequest.expert_role !== 'expert' || !rideRequest.expert_email || !rideRequest.expert_is_verified || rideRequest.expert_is_hidden) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'This guide is no longer available.' }, { status: 409 });
    }
    const requestedDate = String(rideRequest.preferred_date).slice(0, 10);
    const eventDate = toKathmanduTimestamp(requestedDate, rideRequest.preferred_time);
    if (Number.isNaN(eventDate.getTime()) || eventDate.getTime() <= Date.now()) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'The quoted ride time has passed. Ask the guide for a new date.' }, { status: 409 });
    }

    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [rideRequest.expert_user_id, requestedDate]);
    const association = await client.query(
      'SELECT 1 FROM expert_trails WHERE expert_user_id = $1 AND trail_id = $2 LIMIT 1',
      [rideRequest.expert_user_id, rideRequest.trail_id]
    );
    if (!association.rows.length) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'The guide is no longer associated with this trail.' }, { status: 409 });
    }

    const conflict = await client.query(
      `SELECT id FROM events WHERE host_user_id = $1 AND status = 'published'
        AND (event_date AT TIME ZONE 'Asia/Kathmandu')::date = $2::date LIMIT 1`,
      [rideRequest.expert_user_id, requestedDate]
    );
    if (conflict.rows.length) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'The guide is no longer available on this date. Please ask for another date.' }, { status: 409 });
    }

    const commissionPercent = getGuidedRideCommissionPercent();
    const totalPrice = Number(rideRequest.quoted_price_npr) * Number(rideRequest.group_size);
    const split = calculateGuidedRideSplit(totalPrice, commissionPercent);
    const eventResult = await client.query(
      `INSERT INTO events (
        title, description, trail_id, event_date, organizer_name, organizer_email,
        max_participants, current_participants, meeting_point, difficulty,
        required_expertise, sport_type, city, price_npr, host_user_id, is_private, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, NULL, $8, $9, $10, NULL, $11, $12, TRUE, 'published')
      RETURNING id`,
      [
        `Guided ride: ${rideRequest.trail_name}`,
        `Private guided ride with ${rideRequest.expert_name || 'your guide'} on ${rideRequest.trail_name}.`,
        rideRequest.trail_id,
        eventDate,
        rideRequest.expert_name || 'Local guide',
        rideRequest.expert_email,
        rideRequest.group_size,
        rideRequest.difficulty,
        expertiseForDifficulty(rideRequest.difficulty),
        rideRequest.sport_type,
        rideRequest.quoted_price_npr,
        rideRequest.expert_user_id,
      ]
    );
    const eventId = eventResult.rows[0].id as string;
    const bookingResult = await client.query(
      `INSERT INTO bookings (event_id, user_id, spots, total_price_npr, status, guided_ride_request_id, platform_fee_percent)
       VALUES ($1, $2, $3, $4, 'pending', $5, $6)
       RETURNING id`,
      [eventId, auth.sub, rideRequest.group_size, totalPrice, requestId, commissionPercent]
    );
    const bookingId = bookingResult.rows[0].id as string;
    const qrPayload = JSON.stringify({ booking_id: bookingId, amount_npr: totalPrice, currency: 'NPR' });
    await client.query(
      `INSERT INTO payments (booking_id, amount_npr, status, qr_payload, provider)
       VALUES ($1, $2, 'pending', $3, 'esewa')`,
      [bookingId, totalPrice, qrPayload]
    );
    await client.query(
      `UPDATE guided_ride_requests SET status = 'payment_pending', event_id = $2,
              commission_percent = $3, updated_at = NOW()
       WHERE id = $1`,
      [requestId, eventId, commissionPercent]
    );
    await client.query('COMMIT');
    return NextResponse.json({
      event_id: eventId,
      booking_id: bookingId,
      pricing: {
        ...split,
        pricePerRiderNpr: Number(rideRequest.quoted_price_npr),
        groupSize: Number(rideRequest.group_size),
      },
    }, { status: 201 });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('Error accepting guided ride quote:', error);
    return NextResponse.json({ error: 'Failed to accept the guided ride quote.' }, { status: 500 });
  } finally {
    client.release();
  }
}
