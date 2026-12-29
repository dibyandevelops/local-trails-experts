import { NextRequest, NextResponse } from 'next/server';
import { revalidatePublicEventCount } from '@/lib/revalidate-public-events';
import pool from '@/lib/db';
import { Event, CreateEventInput } from '@/types';
import { getAuthFromRequest } from '@/lib/auth';
import { isAllowedImageUrl } from '@/lib/image-url';
import { eventParticipantCountSql } from '@/lib/event-participant-count';

const MAX_EVENT_TITLE_LENGTH = 160;
const MAX_EVENT_DESCRIPTION_LENGTH = 5000;
const MAX_EVENT_ALERT_LENGTH = 500;
const MAX_EVENT_TEXT_LENGTH = 240;
const MAX_QR_IMAGE_LENGTH = 500_000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: eventId } = await params;
    const result = await pool.query(
      `
      SELECT
        e.id,
        e.title,
        e.description,
        e.trail_alert,
        e.trail_id,
        e.event_date,
        e.organizer_name,
        e.organizer_email,
        e.max_participants,
        e.current_participants,
        e.meeting_point,
        e.difficulty,
        e.required_expertise,
        e.sport_type,
        e.city,
        e.price_npr,
        e.qr_image_url,
        e.host_user_id,
        e.organization_id,
        e.status,
        e.is_private,
        EXISTS (
          SELECT 1
          FROM bookings guided_booking
          WHERE guided_booking.event_id = e.id
            AND guided_booking.guided_ride_request_id IS NOT NULL
        ) AS is_guided_ride_event,
        ${eventParticipantCountSql()} AS canonical_participants,
        e.created_at,
        e.updated_at,
        t.id as trail_table_id,
        t.name as trail_name,
        t.description as trail_description,
        t.difficulty as trail_difficulty,
        t.sport_type as trail_sport_type,
        t.location as trail_location,
        t.latitude as trail_latitude,
        t.longitude as trail_longitude,
        t.distance_km as trail_distance_km,
        t.elevation_gain_m as trail_elevation_gain_m,
        t.estimated_time_hours as trail_estimated_time_hours,
        t.trail_thumbnail_url as trail_image_url
      FROM events e
      LEFT JOIN trails t ON e.trail_id = t.id
      WHERE e.id = $1
      LIMIT 1
    `,
      [eventId]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const row = result.rows[0];
    if (row.is_private) {
      const auth = getAuthFromRequest(request);
      if (!auth) {
        return NextResponse.json({ error: 'Event not found' }, { status: 404 });
      }
      const accountResult = await pool.query(
        'SELECT id, role, email, is_verified_expert, is_hidden FROM users WHERE id = $1 LIMIT 1',
        [auth.sub]
      );
      const account = accountResult.rows[0];
      let canViewPrivateEvent = account?.role === 'admin';
      if (
        account?.role === 'expert' &&
        account.is_verified_expert &&
        !account.is_hidden &&
        row.host_user_id === account.id
      ) {
        canViewPrivateEvent = true;
      }
      if (account?.role === 'participant' && account.email) {
        const participantAccess = await pool.query(
          `SELECT EXISTS (
             SELECT 1 FROM bookings
             WHERE event_id = $1 AND user_id = $2 AND status <> 'cancelled'
           ) OR EXISTS (
             SELECT 1 FROM event_participants
             WHERE event_id = $1 AND LOWER(participant_email) = LOWER($3)
           ) AS allowed`,
          [eventId, account.id, account.email]
        );
        canViewPrivateEvent = Boolean(participantAccess.rows[0]?.allowed);
      }
      if (!canViewPrivateEvent) {
        return NextResponse.json({ error: 'Event not found' }, { status: 404 });
      }
    }

    const event: Event = {
      id: row.id,
      title: row.title,
      description: row.description,
      trail_alert: row.trail_alert,
      trail_id: row.trail_id,
      trail:
        row.trail_id && row.trail_table_id
          ? {
              id: row.trail_table_id,
              name: row.trail_name,
              description: row.trail_description,
              difficulty: row.trail_difficulty,
              sport_type: row.trail_sport_type,
              location: row.trail_location,
              latitude: row.trail_latitude,
              longitude: row.trail_longitude,
              distance_km: row.trail_distance_km,
              elevation_gain_m: row.trail_elevation_gain_m,
              estimated_time_hours: row.trail_estimated_time_hours,
              image_url: row.trail_image_url,
              created_at: '',
              updated_at: '',
              route_data: row.route_data,
            }
          : undefined,
      event_date: row.event_date,
      organizer_name: row.organizer_name,
      organizer_email: row.organizer_email,
      max_participants: row.max_participants,
      current_participants: row.canonical_participants,
      meeting_point: row.meeting_point,
      difficulty: row.difficulty,
      required_expertise: row.required_expertise,
      sport_type: row.sport_type,
      city: row.city,
      price_npr: row.price_npr ?? 0,
      qr_image_url: row.qr_image_url ?? null,
      is_guided_ride_event: Boolean(row.is_guided_ride_event),
      host_user_id: row.host_user_id,
      organization_id: row.organization_id ?? null,
      status: row.status || 'published',
      created_at: row.created_at,
      updated_at: row.updated_at,
    };

    return NextResponse.json({ event }, { status: 200 });
  } catch (error) {
    console.error('Error fetching event:', error);
    return NextResponse.json(
      { error: 'Failed to fetch event' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || (auth.role !== 'admin' && auth.role !== 'expert')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: eventId } = await params;
    const body = (await request.json()) as Partial<CreateEventInput>;

    const existing = await pool.query(
      `SELECT id, host_user_id, organization_id,
              EXISTS (
                SELECT 1 FROM bookings b
                WHERE b.event_id = events.id AND b.guided_ride_request_id IS NOT NULL
              ) AS is_guided_ride_event
       FROM events WHERE id = $1 LIMIT 1`,
      [eventId]
    );
    const eventRow = existing.rows[0];

    if (!eventRow) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    if (auth.role === 'expert' && eventRow.host_user_id !== auth.sub) {
      return NextResponse.json(
        { error: 'Experts can only edit their own events.' },
        { status: 403 }
      );
    }

    if (Object.prototype.hasOwnProperty.call(body, 'qr_image_url') && eventRow.is_guided_ride_event) {
      return NextResponse.json(
        { error: 'Guided ride payments use the LocoXperts QR managed by an admin.' },
        { status: 403 }
      );
    }

    const updateParams: unknown[] = [];
    const updates: string[] = [];
    const addUpdate = (column: string, value: unknown) => {
      updateParams.push(value);
      updates.push(`${column} = $${updateParams.length}`);
    };
    const hasField = (field: keyof CreateEventInput) =>
      Object.prototype.hasOwnProperty.call(body, field);
    const getText = (field: keyof CreateEventInput) =>
      typeof body[field] === 'string' ? String(body[field]).trim() : body[field];
    if (hasField('event_date')) {
      const timestamp = new Date(String(body.event_date || '')).getTime();
      if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
        return NextResponse.json({ error: 'Choose a valid future event date and time.' }, { status: 400 });
      }
    }

    if (
      (hasField('title') && String(body.title || '').trim().length > MAX_EVENT_TITLE_LENGTH) ||
      (hasField('description') && String(body.description || '').length > MAX_EVENT_DESCRIPTION_LENGTH) ||
      (hasField('trail_alert') && String(body.trail_alert || '').length > MAX_EVENT_ALERT_LENGTH) ||
      (hasField('organizer_name') && String(body.organizer_name || '').length > MAX_EVENT_TEXT_LENGTH) ||
      (hasField('meeting_point') && String(body.meeting_point || '').length > MAX_EVENT_TEXT_LENGTH) ||
      (hasField('city') && String(body.city || '').length > MAX_EVENT_TEXT_LENGTH)
    ) {
      return NextResponse.json({ error: 'Event details are too long.' }, { status: 400 });
    }
    if (
      hasField('organizer_email') &&
      body.organizer_email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.organizer_email).trim())
    ) {
      return NextResponse.json({ error: 'Invalid organizer email.' }, { status: 400 });
    }
    if (
      hasField('max_participants') &&
      (!Number.isInteger(Number(body.max_participants)) ||
        Number(body.max_participants) < 1 ||
        Number(body.max_participants) > 500)
    ) {
      return NextResponse.json(
        { error: 'max_participants must be between 1 and 500.' },
        { status: 400 }
      );
    }
    if (
      hasField('price_npr') &&
      (!Number.isFinite(Number(body.price_npr)) ||
        Number(body.price_npr) < 0 ||
        Number(body.price_npr) > 1_000_000)
    ) {
      return NextResponse.json({ error: 'Invalid event price.' }, { status: 400 });
    }
    if (
      hasField('qr_image_url') &&
      body.qr_image_url &&
      !isAllowedImageUrl(String(body.qr_image_url), MAX_QR_IMAGE_LENGTH)
    ) {
      return NextResponse.json(
        { error: 'QR image must be a valid HTTPS image URL or supported image upload.' },
        { status: 400 }
      );
    }

    if (hasField('title')) addUpdate('title', getText('title') || null);
    if (hasField('description')) addUpdate('description', getText('description') ?? null);
    if (hasField('trail_alert')) addUpdate('trail_alert', getText('trail_alert') ?? null);
    if (hasField('trail_id')) addUpdate('trail_id', body.trail_id ?? null);
    if (hasField('event_date')) addUpdate('event_date', body.event_date || null);
    if (hasField('organizer_name')) addUpdate('organizer_name', getText('organizer_name') ?? null);
    if (hasField('organizer_email')) addUpdate('organizer_email', getText('organizer_email') ?? null);
    if (hasField('meeting_point')) addUpdate('meeting_point', getText('meeting_point') ?? null);
    if (hasField('difficulty')) addUpdate('difficulty', getText('difficulty') ?? null);
    if (hasField('required_expertise')) addUpdate('required_expertise', getText('required_expertise') ?? null);
    if (hasField('sport_type')) addUpdate('sport_type', getText('sport_type') ?? null);
    if (hasField('city')) addUpdate('city', getText('city') ?? null);
    if (hasField('price_npr')) addUpdate('price_npr', body.price_npr ?? null);
    if (hasField('max_participants')) addUpdate('max_participants', body.max_participants ?? null);
    if (hasField('qr_image_url')) addUpdate('qr_image_url', getText('qr_image_url') ?? null);

    if (hasField('organization_id')) {
      const organizationId = body.organization_id ? String(body.organization_id).trim() : null;
      if (organizationId) {
        if (!UUID_REGEX.test(organizationId)) {
          return NextResponse.json({ error: 'Choose a valid organization.' }, { status: 400 });
        }
        const eventHostUserId = auth.role === 'expert' ? auth.sub : eventRow.host_user_id;
        if (!eventHostUserId) {
          return NextResponse.json(
            { error: 'Select an approved guide host before associating an organization.' },
            { status: 400 }
          );
        }
        const membership = await pool.query(
          `
          SELECT 1
          FROM organization_members om
          JOIN organizations o ON o.id = om.organization_id
          JOIN users u ON u.id = om.user_id
          WHERE om.organization_id = $1
            AND om.user_id = $2
            AND om.status = 'active'
            AND om.role IN ('org_owner', 'org_admin', 'org_editor')
            AND o.is_active = TRUE
            AND o.is_verified = TRUE
            AND u.role = 'expert'
            AND u.is_verified_expert = TRUE
          LIMIT 1
          `,
          [organizationId, eventHostUserId]
        );
        if (membership.rows.length === 0) {
          return NextResponse.json(
            { error: 'Only an active organization member who is a verified guide can host its public events.' },
            { status: 403 }
          );
        }
      }
      addUpdate('organization_id', organizationId);
    }

    if (updates.length === 0) {
      return NextResponse.json({ event: eventRow }, { status: 200 });
    }

    updateParams.push(eventId);
    const result = await pool.query(
      `
      UPDATE events
      SET ${updates.join(', ')}, updated_at = NOW()
      WHERE id = $${updateParams.length}
      RETURNING *
      `,
      updateParams
    );

    revalidatePublicEventCount();
    return NextResponse.json(
      {
        event: {
          ...result.rows[0],
          is_guided_ride_event: Boolean(eventRow.is_guided_ride_event),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error updating event:', error);
    return NextResponse.json(
      { error: 'Failed to update event' },
      { status: 500 }
    );
  }
}
