import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { Event } from '@/types';
import { eventParticipantCountSql } from '@/lib/event-participant-count';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: hostId } = await params;
    const auth = getAuthFromRequest(request);
    let canViewParticipants = false;
    if (auth) {
      const currentAccount = await pool.query(
        'SELECT role, is_verified_expert, is_hidden FROM users WHERE id = $1 LIMIT 1',
        [auth.sub]
      );
      const account = currentAccount.rows[0];
      canViewParticipants = Boolean(
        account?.role === 'admin' ||
        (auth.sub === hostId && account?.role === 'expert' && account.is_verified_expert && !account.is_hidden)
      );
    }

    const query = `
      SELECT
        e.id,
        e.title,
        e.description,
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
        e.host_user_id,
        e.organization_id,
        e.status,
        e.created_at,
        e.updated_at,
        CASE WHEN $2::boolean THEN COALESCE(
          json_agg(
            json_build_object(
              'id', ep.id,
              'event_id', ep.event_id,
              'participant_name', ep.participant_name,
              'participant_email', ep.participant_email,
              'phone', ep.phone,
              'expertise_level', ep.expertise_level,
              'joined_at', ep.joined_at
            )
          ) FILTER (WHERE ep.id IS NOT NULL),
          '[]'
        ) ELSE '[]'::json END AS participants
      FROM events e
      LEFT JOIN LATERAL (
        SELECT
          ep.id,
          ep.event_id,
          ep.participant_name,
          ep.participant_email,
          ep.phone,
          ep.expertise_level,
          ep.joined_at
        FROM event_participants ep
        WHERE ep.event_id = e.id
          AND NOT EXISTS (
            SELECT 1
            FROM bookings b
            JOIN users u ON u.id = b.user_id
            WHERE b.event_id = e.id
              AND b.status <> 'cancelled'
              AND LOWER(u.email) = LOWER(ep.participant_email)
          )
        UNION ALL
        SELECT
          b.id,
          b.event_id,
          COALESCE(u.name, u.email),
          u.email,
          u.phone,
          COALESCE(e.required_expertise, 'beginner'),
          b.created_at
        FROM bookings b
        JOIN users u ON u.id = b.user_id
        WHERE b.event_id = e.id
          AND b.status <> 'cancelled'
      ) ep ON $2::boolean = TRUE
      WHERE e.host_user_id = $1
        AND (
          $2::boolean = TRUE
          OR (COALESCE(e.status, 'published') = 'published' AND COALESCE(e.is_private, FALSE) = FALSE)
        )
      GROUP BY e.id
      ORDER BY e.event_date ASC
    `;

    const result = await pool.query(query, [hostId, canViewParticipants]);

    const events = result.rows.map((row: any) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      trail_id: row.trail_id,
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
      host_user_id: row.host_user_id,
      organization_id: row.organization_id,
      status: row.status || 'published',
      created_at: row.created_at,
      updated_at: row.updated_at,
      participants: Array.isArray(row.participants) ? row.participants : [],
    }));

    return NextResponse.json({ events }, { status: 200 });
  } catch (error) {
    console.error('Error fetching expert events:', error);
    return NextResponse.json(
      { error: 'Failed to fetch expert events' },
      { status: 500 }
    );
  }
}
