import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { getGuidedRideCommissionPercent } from '@/lib/guided-ride-pricing';

export async function GET(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'participant') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const account = await pool.query("SELECT id FROM users WHERE id = $1 AND role = 'participant' LIMIT 1", [auth.sub]);
    if (!account.rows.length) return NextResponse.json({ error: 'Participant account required.' }, { status: 403 });
    const result = await pool.query(
      `SELECT r.id, r.trail_id, r.expert_user_id, r.preferred_date::text AS preferred_date,
              r.preferred_time, r.group_size, r.requester_phone, r.notes, r.quoted_price_npr,
              r.expert_response_note, r.status, r.event_id, r.commission_percent,
              r.created_at, t.name AS trail_name, t.slug AS trail_slug,
              t.location AS trail_location, u.name AS expert_name
       FROM guided_ride_requests r
       JOIN trails t ON t.id = r.trail_id
       JOIN users u ON u.id = r.expert_user_id
       WHERE r.participant_user_id = $1
       ORDER BY r.created_at DESC
       LIMIT 100`,
      [auth.sub]
    );
    return NextResponse.json({ requests: result.rows, pilot_commission_percent: getGuidedRideCommissionPercent() }, { status: 200 });
  } catch (error) {
    console.error('Error fetching rider guided rides:', error);
    return NextResponse.json({ error: 'Failed to fetch guided ride requests.' }, { status: 500 });
  }
}
