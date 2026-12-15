import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { sendPushToUserIds } from '@/lib/push';
import { getGuidedRideCommissionPercent } from '@/lib/guided-ride-pricing';
import { sendEmailSafe } from '@/lib/email';
import { buildBrandedEmail, getAppUrl } from '@/lib/email-templates';

function escapeHtml(value: string) {
  const replacements: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character]);
}

export async function GET(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'expert') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const expert = await pool.query(
      `SELECT id FROM users WHERE id = $1 AND role = 'expert' AND is_verified_expert = TRUE AND COALESCE(is_hidden, FALSE) = FALSE LIMIT 1`,
      [auth.sub]
    );
    if (!expert.rows.length) return NextResponse.json({ error: 'Verified guide account required.' }, { status: 403 });

    const result = await pool.query(
      `SELECT r.id, r.trail_id, r.participant_user_id, r.preferred_date::text AS preferred_date,
              r.preferred_time, r.group_size, r.requester_phone, r.notes, r.quoted_price_npr,
              r.expert_response_note, r.status, r.event_id, r.commission_percent, r.created_at,
              r.guide_payout_paid_at, r.guide_payout_reference,
              (r.preferred_date <= (NOW() AT TIME ZONE 'Asia/Kathmandu')::date) AS can_mark_complete,
              t.name AS trail_name, t.slug AS trail_slug, t.location AS trail_location,
              u.name AS rider_name, u.email AS rider_email
       FROM guided_ride_requests r
       JOIN trails t ON t.id = r.trail_id
       JOIN users u ON u.id = r.participant_user_id
       WHERE r.expert_user_id = $1
       ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'quoted' THEN 1 WHEN 'payment_pending' THEN 2 ELSE 3 END,
                r.created_at DESC
       LIMIT 100`,
      [auth.sub]
    );
    return NextResponse.json({ requests: result.rows, pilot_commission_percent: getGuidedRideCommissionPercent() }, { status: 200 });
  } catch (error) {
    console.error('Error fetching guided ride requests:', error);
    return NextResponse.json({ error: 'Failed to fetch guided ride requests.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'expert') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await request.json();
    const requestId = String(body?.id || '').trim();
    const action = String(body?.action || '').trim();
    const responseNote = String(body?.response_note || '').trim();
    const safeResponseNote = escapeHtml(responseNote);
    const price = Number(body?.quoted_price_npr);
    if (!requestId || !['quote', 'decline', 'complete'].includes(action)) {
      return NextResponse.json({ error: 'Choose a request and a valid action.' }, { status: 400 });
    }
    if (action === 'quote' && (!Number.isInteger(price) || price < 1 || price > 1_000_000)) {
      return NextResponse.json({ error: 'Enter a per-rider price from NPR 1 to NPR 1,000,000.' }, { status: 400 });
    }
    if (responseNote.length > 1000) return NextResponse.json({ error: 'Response note is too long.' }, { status: 400 });

    const expert = await pool.query(
      `SELECT id, is_verified_expert, is_hidden FROM users WHERE id = $1 AND role = 'expert' LIMIT 1`,
      [auth.sub]
    );
    if (!expert.rows[0]?.is_verified_expert || expert.rows[0]?.is_hidden) {
      return NextResponse.json({ error: 'Verified guide account required.' }, { status: 403 });
    }

    if (action === 'complete') {
      const completed = await pool.query(
        `UPDATE guided_ride_requests
         SET status = 'completed', updated_at = NOW()
         WHERE id = $1 AND expert_user_id = $2 AND status = 'confirmed'
           AND preferred_date <= (NOW() AT TIME ZONE 'Asia/Kathmandu')::date
         RETURNING participant_user_id, trail_id`,
        [requestId, auth.sub]
      );
      if (!completed.rows.length) {
        return NextResponse.json({ error: 'Only confirmed rides scheduled for today or earlier can be marked complete.' }, { status: 409 });
      }
      await sendPushToUserIds([completed.rows[0].participant_user_id], {
        title: 'How was your guided ride?',
        body: 'Your ride is marked complete. Share quick feedback about your guide and experience.',
        url: '/participants/me#guided-rides',
      });
      return NextResponse.json({ success: true, status: 'completed' }, { status: 200 });
    }

    const current = await pool.query(
      `SELECT r.id, r.status, r.participant_user_id, r.preferred_date, r.group_size,
              t.name AS trail_name, p.name AS rider_name, p.email AS rider_email
       FROM guided_ride_requests r JOIN trails t ON t.id = r.trail_id
       JOIN users p ON p.id = r.participant_user_id
       WHERE r.id = $1 AND r.expert_user_id = $2 LIMIT 1`,
      [requestId, auth.sub]
    );
    const rideRequest = current.rows[0];
    if (!rideRequest) return NextResponse.json({ error: 'Guided ride request not found.' }, { status: 404 });
    if (rideRequest.status !== 'pending') return NextResponse.json({ error: 'Only pending requests can be quoted or declined.' }, { status: 409 });

    if (action === 'quote') {
      const conflict = await pool.query(
        `SELECT id FROM events WHERE host_user_id = $1 AND status = 'published'
          AND (event_date AT TIME ZONE 'Asia/Kathmandu')::date = $2::date LIMIT 1`,
        [auth.sub, rideRequest.preferred_date]
      );
      if (conflict.rows.length) return NextResponse.json({ error: 'You already have an event scheduled on this date.' }, { status: 409 });
    }

    const status = action === 'quote' ? 'quoted' : 'declined';
    const updated = await pool.query(
      `UPDATE guided_ride_requests SET status = $3, quoted_price_npr = $4, expert_response_note = $5,
              updated_at = NOW()
       WHERE id = $1 AND expert_user_id = $2 AND status = 'pending'
       RETURNING participant_user_id`,
      [requestId, auth.sub, status, action === 'quote' ? price : null, responseNote || null]
    );
    if (!updated.rows.length) return NextResponse.json({ error: 'Request has already been updated.' }, { status: 409 });
    const email = buildBrandedEmail({
      subject: action === 'quote' ? `A guide quoted your ride on ${rideRequest.trail_name}` : `Ride request update: ${rideRequest.trail_name}`,
      appUrl: getAppUrl(),
      headline: action === 'quote' ? 'Your guided ride quote is ready' : 'Your guide responded to your request',
      subhead: rideRequest.trail_name,
      greetingName: rideRequest.rider_name || 'Rider',
      bodyHtml: action === 'quote'
        ? `Your guide confirmed the requested date and quoted <strong>NPR ${price.toLocaleString()} per rider</strong> for ${rideRequest.group_size} rider(s). Review the total and accept the quote in your LocoXperts account.`
        : `Your guide declined the guided ride request for ${rideRequest.trail_name}.${safeResponseNote ? `<br/><br/><strong>Guide note:</strong> ${safeResponseNote}` : ''}`,
      bodyText: action === 'quote'
        ? `Your guide confirmed the requested date and quoted NPR ${price.toLocaleString()} per rider for ${rideRequest.group_size} rider(s). Review the total and accept the quote in your LocoXperts account.`
        : `Your guide declined the guided ride request for ${rideRequest.trail_name}.${responseNote ? ` Guide note: ${responseNote}` : ''}`,
    });
    await sendEmailSafe({
      to: rideRequest.rider_email,
      ...email,
      dedupeKey: `guided-ride-response:${requestId}:${status}:${rideRequest.rider_email}`,
    });
    await sendPushToUserIds([updated.rows[0].participant_user_id], {
      title: action === 'quote' ? 'Guide sent a ride quote' : 'Guide declined the ride request',
      body: action === 'quote'
        ? `${rideRequest.trail_name}: NPR ${price.toLocaleString()} per rider. Review it in your account.`
        : `Your guided ride request for ${rideRequest.trail_name} was declined.`,
      url: '/participants/me#guided-rides',
    });
    return NextResponse.json({ success: true, status }, { status: 200 });
  } catch (error) {
    console.error('Error updating guided ride request:', error);
    return NextResponse.json({ error: 'Failed to update guided ride request.' }, { status: 500 });
  }
}
