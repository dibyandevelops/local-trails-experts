import { NextRequest, NextResponse } from 'next/server';
import { revalidatePublicEventCount } from '@/lib/revalidate-public-events';
import pool from '@/lib/db';
import { Event, CreateEventInput, SportType } from '@/types';
import { getAuthFromRequest } from '@/lib/auth';
import { COMMUNITY_NAME } from '@/lib/branding';
import { isAllowedImageUrl } from '@/lib/image-url';
import { rateLimit } from '@/lib/rate-limit';
import { eventParticipantCountSql } from '@/lib/event-participant-count';

const MAX_EVENT_TITLE_LENGTH = 160;
const MAX_EVENT_DESCRIPTION_LENGTH = 5000;
const MAX_EVENT_ALERT_LENGTH = 500;
const MAX_EVENT_TEXT_LENGTH = 240;
const MAX_QR_IMAGE_LENGTH = 500_000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type TrailRequestContext = {
  id: string;
  trail_id: string;
  assigned_expert_user_id: string | null;
  requester_user_id: string | null;
  requester_name: string | null;
  requester_email: string;
  preferred_date: string | null;
  preferred_time: string | null;
  offered_price_npr: number | null;
  nearest_point: string | null;
  description: string | null;
};

export async function GET(request: NextRequest) {
  const limited = await rateLimit(request, 'events-list', 60, 60);
  if (limited) return limited;
  try {
    const searchParams = request.nextUrl.searchParams;
    const expertise = searchParams.get('expertise');
    const city = searchParams.get('city');
    const sport = searchParams.get('sport') as SportType | null;
    const expert = searchParams.get('expert');
    const upcoming = searchParams.get('upcoming') === 'true';
    const community = searchParams.get('community') === 'true';
    const adminEmail = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || '').trim().toLowerCase();
    const communityNameLike = `%${COMMUNITY_NAME.toLowerCase()}%`;

    let query = `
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
        ${eventParticipantCountSql()} AS current_participants,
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
        u.phone as expert_phone,
        e.created_at,
        e.updated_at,
        t.id as trail_table_id,
        t.name as trail_name,
        t.description as trail_description,
        t.difficulty as trail_difficulty,
        t.location as trail_location,
        t.latitude as trail_latitude,
        t.longitude as trail_longitude,
        t.distance_km as trail_distance_km,
        t.elevation_gain_m as trail_elevation_gain_m,
        t.estimated_time_hours as trail_estimated_time_hours,
        t.trail_thumbnail_url as trail_image_url
      FROM events e
      LEFT JOIN trails t ON e.trail_id = t.id
      LEFT JOIN users u ON e.host_user_id = u.id
      WHERE COALESCE(e.status, 'published') = 'published'
        AND COALESCE(e.is_private, FALSE) = FALSE
    `;
    const params: any[] = [];
    let paramIndex = 1;

    if (expertise) {
      query += ` AND e.required_expertise = $${paramIndex}`;
      params.push(expertise);
      paramIndex++;
    }

    if (city) {
      query += ` AND e.city = $${paramIndex}`;
      params.push(city);
      paramIndex++;
    }

    if (sport) {
      query += ` AND e.sport_type = $${paramIndex}`;
      params.push(sport);
      paramIndex++;
    }

    if (expert) {
      query += ` AND e.host_user_id = $${paramIndex}`;
      params.push(expert);
      paramIndex++;
    }

    if (upcoming) {
      query += ` AND e.event_date >= NOW()`;
    }

    if (community) {
      const communityClauses = [
        `LOWER(COALESCE(e.organizer_name, '')) LIKE $${paramIndex}`,
        `LOWER(COALESCE(u.role, '')) = 'admin'`,
      ];
      params.push(communityNameLike);
      paramIndex += 1;

      if (adminEmail) {
        communityClauses.push(`LOWER(COALESCE(e.organizer_email, '')) = $${paramIndex}`);
        params.push(adminEmail);
        paramIndex += 1;
      }

      query += ` AND (${communityClauses.join(' OR ')})`;
    }

    query += ' ORDER BY e.event_date ASC';

    const result = await pool.query(query, params);

    const events: Event[] = result.rows.map((row: any) => ({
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
      current_participants: row.current_participants,
      meeting_point: row.meeting_point,
      difficulty: row.difficulty,
      required_expertise: row.required_expertise,
      sport_type: row.sport_type,
      city: row.city,
      price_npr: row.price_npr ?? 0,
      qr_image_url: row.qr_image_url ?? null,
      host_user_id: row.host_user_id,
      organization_id: row.organization_id ?? null,
      status: row.status || 'published',
      organizer_phone: row.expert_phone ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));

    return NextResponse.json({ events }, { status: 200 });
  } catch (error) {
    console.error('Error fetching events:', error);
    return NextResponse.json(
      { error: 'Failed to fetch events' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, 'events-create', 15, 60);
  if (limited) return limited;

  try {
    const auth = getAuthFromRequest(request);
    if (!auth || (auth.role !== 'admin' && auth.role !== 'expert')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body: CreateEventInput = await request.json();

    const {
      title,
      description,
      trail_alert,
      trail_id,
      event_date,
      organizer_name,
      organizer_email,
      max_participants = 20,
      meeting_point,
      difficulty,
      required_expertise,
      sport_type,
      city,
      price_npr = 0,
      qr_image_url,
      host_user_id,
      organization_id,
      trail_request_id,
    } = body;

    let trailRequestContext: TrailRequestContext | null = null;

    if (trail_request_id) {
      const requestResult = await pool.query<TrailRequestContext>(
        `
        SELECT
          id,
          trail_id,
          assigned_expert_user_id,
          requester_user_id,
          requester_name,
          requester_email,
          to_char(preferred_date::date, 'YYYY-MM-DD') AS preferred_date,
          preferred_time,
          offered_price_npr,
          nearest_point,
          description
        FROM trail_interest_requests
        WHERE id = $1
        LIMIT 1
        `,
        [trail_request_id]
      );

      if (requestResult.rows.length === 0) {
        return NextResponse.json(
          { error: 'Trail request not found.' },
          { status: 404 }
        );
      }

      const requestContext = requestResult.rows[0];
      trailRequestContext = requestContext;
      if (auth.role === 'expert') {
        const accessResult = await pool.query(
          `
          SELECT EXISTS (
            SELECT 1
            FROM trail_interest_requests tir
            WHERE tir.id = $1
              AND (
                tir.assigned_expert_user_id = $2
                OR (
                  tir.assigned_expert_user_id IS NULL
                  AND EXISTS (
                    SELECT 1
                    FROM expert_trails et
                    WHERE et.trail_id = tir.trail_id
                      AND et.expert_user_id = $2
                  )
                )
              )
          ) AS can_manage
          `,
          [trail_request_id, auth.sub]
        );
        if (!accessResult.rows[0]?.can_manage) {
          return NextResponse.json(
            { error: 'This trail request is not assigned to you or associated with your guide profile.' },
            { status: 403 }
          );
        }
      }
      if (trail_id && requestContext.trail_id && trail_id !== requestContext.trail_id) {
        return NextResponse.json(
          { error: 'Selected trail does not match the trail request.' },
          { status: 400 }
        );
      }
    }

    if (auth.role === 'expert') {
      const verifiedResult = await pool.query(
        'SELECT is_verified_expert FROM users WHERE id = $1 LIMIT 1',
        [auth.sub]
      );
      if (!verifiedResult.rows[0]?.is_verified_expert) {
        return NextResponse.json(
          { error: 'Expert verification is pending. Events cannot be created yet.' },
          { status: 403 }
        );
      }
      // Experts can only create events for themselves
      if (host_user_id && host_user_id !== auth.sub) {
        return NextResponse.json(
          { error: 'Experts can only create events for themselves.' },
          { status: 403 }
        );
      }
    }
    if (auth.role === 'admin' && host_user_id) {
      const hostResult = await pool.query(
        'SELECT is_verified_expert FROM users WHERE id = $1 LIMIT 1',
        [host_user_id]
      );
      if (!hostResult.rows[0]?.is_verified_expert) {
        return NextResponse.json(
          { error: 'Selected expert host is not verified yet.' },
          { status: 403 }
        );
      }
    }

    const eventHostUserId = (auth.role === 'expert' ? auth.sub : host_user_id) || null;
    const eventOrganizationId = organization_id ? String(organization_id).trim() : null;
    if (eventOrganizationId && !UUID_REGEX.test(eventOrganizationId)) {
      return NextResponse.json({ error: 'Choose a valid organization.' }, { status: 400 });
    }
    if (eventOrganizationId && !eventHostUserId) {
      return NextResponse.json(
        { error: 'Select an approved guide host before associating an organization.' },
        { status: 400 }
      );
    }
    if (eventOrganizationId) {
      const organizationMembership = await pool.query(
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
        [eventOrganizationId, eventHostUserId]
      );
      if (organizationMembership.rows.length === 0) {
        return NextResponse.json(
          { error: 'Only an active organization member who is a verified guide can host its public events.' },
          { status: 403 }
        );
      }
    }

    if (!title || !event_date || !required_expertise) {
      return NextResponse.json(
        { error: 'Missing required fields: title, event_date, required_expertise' },
        { status: 400 }
      );
    }
    const eventTimestamp = new Date(event_date).getTime();
    if (!Number.isFinite(eventTimestamp) || eventTimestamp <= Date.now()) {
      return NextResponse.json({ error: 'Choose a valid future event date and time.' }, { status: 400 });
    }
    if (
      title.length > MAX_EVENT_TITLE_LENGTH ||
      (description && description.length > MAX_EVENT_DESCRIPTION_LENGTH) ||
      (trail_alert && trail_alert.length > MAX_EVENT_ALERT_LENGTH) ||
      (organizer_name && organizer_name.length > MAX_EVENT_TEXT_LENGTH) ||
      (meeting_point && meeting_point.length > MAX_EVENT_TEXT_LENGTH) ||
      (city && city.length > MAX_EVENT_TEXT_LENGTH)
    ) {
      return NextResponse.json({ error: 'Event details are too long.' }, { status: 400 });
    }
    if (
      organizer_email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(organizer_email).trim())
    ) {
      return NextResponse.json({ error: 'Invalid organizer email.' }, { status: 400 });
    }
    if (
      !Number.isInteger(Number(max_participants)) ||
      Number(max_participants) < 1 ||
      Number(max_participants) > 500
    ) {
      return NextResponse.json(
        { error: 'max_participants must be between 1 and 500.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(Number(price_npr)) || Number(price_npr) < 0 || Number(price_npr) > 1_000_000) {
      return NextResponse.json({ error: 'Invalid event price.' }, { status: 400 });
    }
    if (qr_image_url && !isAllowedImageUrl(String(qr_image_url), MAX_QR_IMAGE_LENGTH)) {
      return NextResponse.json(
        { error: 'QR image must be a valid HTTPS image URL or supported image upload.' },
        { status: 400 }
      );
    }

    const query = `
      INSERT INTO events (
        title,
        description,
        trail_alert,
        trail_id,
        event_date,
        organizer_name,
        organizer_email,
        max_participants,
        meeting_point,
        difficulty,
        required_expertise,
        sport_type,
        city,
        price_npr,
        qr_image_url,
        host_user_id,
        organization_id,
        accepted_trail_request_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
      RETURNING *
    `;

    const result = await pool.query(query, [
      title,
      description || null,
      trail_alert || null,
      trail_id || null,
      event_date,
      organizer_name || null,
      organizer_email || null,
      max_participants,
      meeting_point || null,
      difficulty || null,
      required_expertise,
      sport_type || null,
      city || null,
      price_npr,
      qr_image_url || null,
      eventHostUserId,
      eventOrganizationId,
      trail_request_id || null,
    ]);

    const event: Event = result.rows[0];

    if (trailRequestContext?.requester_email) {
      const [{ buildBrandedEmail, getAppUrl }, { sendEmailSafe }, { sendPushToUserIds }] =
        await Promise.all([
          import('@/lib/email-templates'),
          import('@/lib/email'),
          import('@/lib/push'),
        ]);
      const participantName =
        (trailRequestContext.requester_name || '').trim() ||
        trailRequestContext.requester_email.split('@')[0] ||
        'Participant';
      const participantInsert = await pool.query(
        `
        INSERT INTO event_participants (
          event_id,
          participant_name,
          participant_email,
          phone,
          expertise_level
        )
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (event_id, participant_email) DO NOTHING
        RETURNING id
        `,
        [
          event.id,
          participantName,
          trailRequestContext.requester_email,
          null,
          required_expertise || 'beginner',
        ]
      );

      if (participantInsert.rows.length > 0) {
        await pool.query(
          'UPDATE events SET current_participants = current_participants + 1 WHERE id = $1',
          [event.id]
        );
      }

      const eventDateLabel = new Date(event.event_date).toLocaleString();
      const trailRequestEmail = buildBrandedEmail({
        subject: `Your requested ride is scheduled: ${event.title}`,
        appUrl: getAppUrl(),
        headline: 'Good news — your requested ride is now live',
        subhead: event.title,
        greetingName: participantName,
        bodyHtml: `Your trail request has been converted into an event.<br/><br/><strong>Event:</strong> ${event.title}<br/><strong>Date:</strong> ${eventDateLabel}<br/><strong>Meeting point:</strong> ${meeting_point || trailRequestContext.nearest_point || 'TBD'}<br/><strong>Preferred date:</strong> ${trailRequestContext.preferred_date || 'N/A'}<br/><strong>Preferred time:</strong> ${trailRequestContext.preferred_time || 'N/A'}<br/><strong>Offered price (NPR):</strong> ${trailRequestContext.offered_price_npr ?? 'N/A'}<br/><strong>Nearest point:</strong> ${trailRequestContext.nearest_point || 'N/A'}<br/><br/>You were automatically added as a participant.`,
        bodyText: `Your trail request has been converted into an event.\n\nEvent: ${event.title}\nDate: ${eventDateLabel}\nMeeting point: ${meeting_point || trailRequestContext.nearest_point || 'TBD'}\nPreferred date: ${trailRequestContext.preferred_date || 'N/A'}\nPreferred time: ${trailRequestContext.preferred_time || 'N/A'}\nOffered price (NPR): ${trailRequestContext.offered_price_npr ?? 'N/A'}\nNearest point: ${trailRequestContext.nearest_point || 'N/A'}\n\nYou were automatically added as a participant.`,
      });
      await sendEmailSafe({
        to: trailRequestContext.requester_email,
        ...trailRequestEmail,
        dedupeKey: `trail-request-event-created:${trail_request_id}:${event.id}:${trailRequestContext.requester_email}`,
      });

      if (trailRequestContext.requester_user_id) {
        await sendPushToUserIds([trailRequestContext.requester_user_id], {
          title: 'Your requested ride is scheduled',
          body: `You were added to "${event.title}".`,
          url: `/events/${event.id}`,
        });
      }
    }

    if (trail_request_id) {
      if (auth.role === 'admin') {
        await pool.query('DELETE FROM trail_interest_requests WHERE id = $1', [
          trail_request_id,
        ]);
      } else {
        await pool.query(
          `
          DELETE FROM trail_interest_requests tir
          WHERE tir.id = $1
            AND (
              tir.assigned_expert_user_id = $2
              OR (
                tir.assigned_expert_user_id IS NULL
                AND EXISTS (
                  SELECT 1 FROM expert_trails et
                  WHERE et.trail_id = tir.trail_id AND et.expert_user_id = $2
                )
              )
            )
        `,
          [trail_request_id, auth.sub]
        );
      }
    }

    revalidatePublicEventCount();
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error('Error creating event:', error);
    return NextResponse.json(
      { error: 'Failed to create event' },
      { status: 500 }
    );
  }
}
