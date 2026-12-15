import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { sendEmailSafe } from '@/lib/email';
import { buildBrandedEmail, getAppUrl } from '@/lib/email-templates';
import { sendPushToUserIds } from '@/lib/push';
import { getNepalDateString } from '@/lib/nepal-date';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const limited = await rateLimit(request, 'guided-ride-request', 5, 60);
    if (limited) return limited;

    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'participant') {
      return NextResponse.json({ error: 'Sign in as a rider to request a guided ride.' }, { status: 401 });
    }

    const { id: trailIdentifier } = await params;
    const body = await request.json();
    const expertId = String(body?.expert_user_id || '').trim();
    const preferredDate = String(body?.preferred_date || '').trim();
    const preferredTime = String(body?.preferred_time || '').trim();
    const phone = String(body?.requester_phone || '').trim();
    const notes = String(body?.notes || '').trim();
    const groupSize = Number(body?.group_size);

    if (!UUID_RE.test(expertId) || !DATE_RE.test(preferredDate) || !Number.isInteger(groupSize) || groupSize < 1 || groupSize > 10) {
      return NextResponse.json({ error: 'Choose a guide, valid date, and group size from 1 to 10.' }, { status: 400 });
    }
    const date = new Date(`${preferredDate}T12:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== preferredDate) {
      return NextResponse.json({ error: 'Choose a valid ride date.' }, { status: 400 });
    }
    if (preferredDate < getNepalDateString()) {
      return NextResponse.json({ error: 'Ride date cannot be in the past.' }, { status: 400 });
    }
    if (preferredTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)) {
      return NextResponse.json({ error: 'Choose a valid preferred time.' }, { status: 400 });
    }
    if (phone.length > 50 || notes.length > 2000) {
      return NextResponse.json({ error: 'Phone or notes are too long.' }, { status: 400 });
    }
    if (body?.accepted_terms !== true) {
      return NextResponse.json({ error: 'Accept the guided ride terms to continue.' }, { status: 400 });
    }

    const [trailResult, expertResult, participantResult] = await Promise.all([
      pool.query(
        `SELECT id, name, slug FROM trails WHERE (id::text = $1 OR slug = $1) AND status = 'approved' AND COALESCE(is_hidden, FALSE) = FALSE LIMIT 1`,
        [trailIdentifier]
      ),
      pool.query(
        `SELECT id, name, email FROM users WHERE id = $1 AND role = 'expert' AND is_verified_expert = TRUE AND COALESCE(is_hidden, FALSE) = FALSE LIMIT 1`,
        [expertId]
      ),
      pool.query('SELECT id, name, email, phone FROM users WHERE id = $1 AND role = \'participant\' LIMIT 1', [auth.sub]),
    ]);
    const trail = trailResult.rows[0];
    const expert = expertResult.rows[0];
    const participant = participantResult.rows[0];
    if (!trail) return NextResponse.json({ error: 'Trail not found.' }, { status: 404 });
    if (!expert?.email) return NextResponse.json({ error: 'This guide is not available for booking.' }, { status: 404 });
    if (!participant?.email) return NextResponse.json({ error: 'Rider account details are incomplete.' }, { status: 400 });

    const association = await pool.query(
      'SELECT 1 FROM expert_trails WHERE expert_user_id = $1 AND trail_id = $2 LIMIT 1',
      [expert.id, trail.id]
    );
    if (!association.rows.length) {
      return NextResponse.json({ error: 'This guide is not associated with the selected trail.' }, { status: 400 });
    }

    const duplicate = await pool.query(
      `SELECT id FROM guided_ride_requests WHERE participant_user_id = $1 AND expert_user_id = $2 AND trail_id = $3 AND preferred_date = $4::date AND status IN ('pending', 'quoted', 'payment_pending') LIMIT 1`,
      [auth.sub, expert.id, trail.id, preferredDate]
    );
    if (duplicate.rows.length) {
      return NextResponse.json({ error: 'You already have an active request for this guide and date.' }, { status: 409 });
    }

    const created = await pool.query(
      `INSERT INTO guided_ride_requests (trail_id, expert_user_id, participant_user_id, preferred_date, preferred_time, group_size, requester_phone, notes)
       VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8)
       RETURNING id`,
      [trail.id, expert.id, participant.id, preferredDate, preferredTime || null, groupSize, phone || participant.phone || null, notes || null]
    );

    const email = buildBrandedEmail({
      subject: `Guided ride request: ${trail.name}`,
      appUrl: getAppUrl(),
      headline: 'New guided ride request',
      subhead: trail.name,
      bodyHtml: `${participant.name || 'A rider'} requested a guided ride for ${preferredDate}${preferredTime ? ` at ${preferredTime}` : ''}. Group size: ${groupSize}. Sign in to review availability and send a price quote.`,
      bodyText: `${participant.name || 'A rider'} requested a guided ride on ${trail.name} for ${preferredDate}${preferredTime ? ` at ${preferredTime}` : ''}. Group size: ${groupSize}. Sign in to review availability and send a price quote.`,
    });
    await Promise.all([
      sendEmailSafe({ to: expert.email, ...email, dedupeKey: `guided-ride-request:${created.rows[0].id}:${expert.email}` }),
      sendPushToUserIds([expert.id], {
        title: 'New guided ride request',
        body: `${participant.name || 'A rider'} requested ${trail.name}.`,
        url: '/experts/me#guided-ride-requests',
      }),
    ]);

    return NextResponse.json({ request: { id: created.rows[0].id } }, { status: 201 });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      return NextResponse.json({ error: 'You already have an active request for this guide and date.' }, { status: 409 });
    }
    console.error('Error creating guided ride request:', error);
    return NextResponse.json({ error: 'Failed to send guided ride request.' }, { status: 500 });
  }
}
