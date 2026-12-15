import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

type NotificationTone = 'info' | 'success' | 'warning' | 'danger';

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  description: string;
  href: string;
  createdAt: string;
  tone: NotificationTone;
  read?: boolean;
};

function toIsoDate(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.trim()) return new Date(value).toISOString();
  return new Date().toISOString();
}

function sortAndLimit(items: NotificationItem[], limit = 8) {
  return items
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit);
}

function normalizeNotificationIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => String(item || '').trim())
        .filter((item) => item.length > 0 && item.length <= 240)
    )
  ).slice(0, 50);
}

async function applyNotificationReceipts(userId: string, items: NotificationItem[]) {
  const ids = items.map((item) => item.id);
  if (ids.length === 0) return { notifications: [], unreadCount: 0 };

  const receiptResult = await pool.query(
    `
    SELECT notification_id, read_at, dismissed_at
    FROM notification_receipts
    WHERE user_id = $1
      AND notification_id = ANY($2::text[])
    `,
    [userId, ids]
  );
  const receipts = new Map<
    string,
    { read_at: string | Date | null; dismissed_at: string | Date | null }
  >(receiptResult.rows.map((row) => [row.notification_id, row]));
  const visible = items
    .filter((item) => !receipts.get(item.id)?.dismissed_at)
    .map((item) => ({ ...item, read: Boolean(receipts.get(item.id)?.read_at) }));
  const recent = sortAndLimit(visible);

  return {
    notifications: recent,
    unreadCount: recent.filter((item) => !item.read).length,
  };
}

export async function GET(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const notifications: NotificationItem[] = [];

    const userResult = await pool.query(
      `
      SELECT id, name, role, bio, city, sports, phone, is_verified_expert
      FROM users
      WHERE id = $1
      LIMIT 1
      `,
      [auth.sub]
    );
    const user = userResult.rows[0];

    if (user) {
      const sports = Array.isArray(user.sports) ? user.sports : [];
      const profileIncomplete = !user.name || !user.city || sports.length === 0 || !user.phone;
      if (profileIncomplete && auth.role !== 'admin') {
        notifications.push({
          id: `profile-${auth.sub}`,
          type: 'profile',
          title: 'Complete your profile',
          description: 'Add your name, city, sport interests, and phone so requests work better.',
          href: auth.role === 'expert' ? '/experts/me' : '/participants/me',
          createdAt: new Date().toISOString(),
          tone: 'warning',
        });
      }

      if (auth.role === 'expert' && !user.is_verified_expert) {
        notifications.push({
          id: `expert-verification-${auth.sub}`,
          type: 'expert_verification',
          title: 'Expert verification pending',
          description: 'Complete or update verification details before promoting ride programs.',
          href: '/experts/me',
          createdAt: new Date().toISOString(),
          tone: 'warning',
        });
      }
    }

    if (auth.role === 'admin') {
      const [
        expertApps,
        storeRequests,
        trailRequests,
        pendingTrails,
        rideRequests,
        paymentProofs,
        rideNotes,
        recentEvents,
        upcomingEvents,
        eventParticipants,
        eventBookings,
      ] = await Promise.all([
          pool.query(
            `
            SELECT id, name, email, created_at
            FROM expert_applications
            WHERE status = 'pending'
            ORDER BY created_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT id, store_name, city, created_at
            FROM store_requests
            WHERE status = 'pending'
            ORDER BY created_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT tir.id, tir.requester_name, tir.requester_email, t.name AS trail_name, tir.created_at
            FROM trail_interest_requests tir
            JOIN trails t ON t.id = tir.trail_id
            ORDER BY tir.created_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT id, name, created_at
            FROM trails
            WHERE status = 'pending'
            ORDER BY created_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT r.id, r.requester_name, r.requester_email, p.title AS program_title, r.created_at
            FROM expert_ride_program_requests r
            JOIN expert_ride_programs p ON p.id = r.program_id
            WHERE r.status = 'pending'
            ORDER BY r.created_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT p.id, p.created_at, p.proof_submitted_at, e.title AS event_title
            FROM payments p
            JOIN bookings b ON b.id = p.booking_id
            JOIN events e ON e.id = b.event_id
            WHERE p.status = 'pending'
              AND p.proof_image_url IS NOT NULL
            ORDER BY COALESCE(p.proof_submitted_at, p.created_at) DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT
              rn.id,
              rn.title,
              rn.updated_at,
              rn.created_at,
              u.name AS expert_name,
              u.email AS expert_email,
              o.name AS organization_name
            FROM ride_notes rn
            LEFT JOIN users u ON u.id = rn.expert_user_id
            LEFT JOIN organizations o ON o.id = rn.organization_id
            WHERE rn.status = 'pending_review'
            ORDER BY rn.updated_at DESC, rn.created_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT e.id, e.title, e.created_at, e.event_date, u.name AS host_name, u.email AS host_email
            FROM events e
            LEFT JOIN users u ON u.id = e.host_user_id
            WHERE e.created_at >= NOW() - INTERVAL '7 days'
              AND e.event_date >= NOW()
            ORDER BY e.created_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT id, title, event_date, organizer_name
            FROM events
            WHERE event_date >= NOW()
              AND event_date <= NOW() + INTERVAL '7 days'
            ORDER BY event_date ASC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT ep.id, ep.participant_name, ep.participant_email, ep.joined_at, e.title AS event_title
            FROM event_participants ep
            JOIN events e ON e.id = ep.event_id
            ORDER BY ep.joined_at DESC
            LIMIT 5
            `
          ),
          pool.query(
            `
            SELECT b.id, b.spots, b.status, b.created_at, e.title AS event_title, u.name AS participant_name, u.email AS participant_email
            FROM bookings b
            JOIN events e ON e.id = b.event_id
            JOIN users u ON u.id = b.user_id
            WHERE b.status <> 'cancelled'
            ORDER BY b.created_at DESC
            LIMIT 5
            `
          ),
        ]);

      expertApps.rows.forEach((row) => {
        notifications.push({
          id: `expert-application-${row.id}`,
          type: 'expert_application',
          title: 'Expert application pending',
          description: `${row.name || row.email} is waiting for review.`,
          href: '/admin#requests',
          createdAt: toIsoDate(row.created_at),
          tone: 'warning',
        });
      });

      storeRequests.rows.forEach((row) => {
        notifications.push({
          id: `store-request-${row.id}`,
          type: 'store_request',
          title: 'Bike shop request pending',
          description: `${row.store_name} in ${row.city || 'Kathmandu'} needs admin review.`,
          href: '/admin#requests',
          createdAt: toIsoDate(row.created_at),
          tone: 'warning',
        });
      });

      trailRequests.rows.forEach((row) => {
        notifications.push({
          id: `trail-request-${row.id}`,
          type: 'trail_request',
          title: 'Trail help request',
          description: `${row.requester_name || row.requester_email || 'A rider'} requested help for ${row.trail_name}.`,
          href: '/admin#requests',
          createdAt: toIsoDate(row.created_at),
          tone: 'info',
        });
      });

      pendingTrails.rows.forEach((row) => {
        notifications.push({
          id: `pending-trail-${row.id}`,
          type: 'pending_trail',
          title: 'Trail pending approval',
          description: `${row.name} is waiting in the trail moderation queue.`,
          href: '/admin#operations',
          createdAt: toIsoDate(row.created_at),
          tone: 'warning',
        });
      });

      rideRequests.rows.forEach((row) => {
        notifications.push({
          id: `admin-ride-request-${row.id}`,
          type: 'ride_program_request',
          title: 'Ride with Experts request',
          description: `${row.requester_name || row.requester_email || 'A participant'} requested ${row.program_title}.`,
          href: '/admin#operations',
          createdAt: toIsoDate(row.created_at),
          tone: 'info',
        });
      });

      paymentProofs.rows.forEach((row) => {
        notifications.push({
          id: `payment-proof-${row.id}`,
          type: 'payment_review',
          title: 'Payment proof needs review',
          description: `${row.event_title} has a submitted payment proof.`,
          href: '/admin#operations',
          createdAt: toIsoDate(row.proof_submitted_at || row.created_at),
          tone: 'warning',
        });
      });

      recentEvents.rows.forEach((row) => {
        notifications.push({
          id: `event-created-${row.id}`,
          type: 'event_created',
          title: 'New event created',
          description: `${row.title} was added${row.host_name || row.host_email ? ` by ${row.host_name || row.host_email}` : ''}.`,
          href: '/admin#content',
          createdAt: toIsoDate(row.created_at),
          tone: 'info',
        });
      });

      upcomingEvents.rows.forEach((row) => {
        notifications.push({
          id: `event-upcoming-${row.id}`,
          type: 'event_upcoming',
          title: 'Event coming up this week',
          description: `${row.title} is scheduled soon${row.organizer_name ? ` by ${row.organizer_name}` : ''}.`,
          href: '/admin#content',
          createdAt: new Date().toISOString(),
          tone: 'warning',
        });
      });

      eventParticipants.rows.forEach((row) => {
        notifications.push({
          id: `admin-event-participant-${row.id}`,
          type: 'event_participant',
          title: 'New event participant',
          description: `${row.participant_name || row.participant_email || 'A participant'} joined ${row.event_title}.`,
          href: '/admin#content',
          createdAt: toIsoDate(row.joined_at),
          tone: 'success',
        });
      });

      eventBookings.rows.forEach((row) => {
        notifications.push({
          id: `admin-event-booking-${row.id}`,
          type: 'event_booking',
          title: 'New event booking',
          description: `${row.participant_name || row.participant_email || 'A participant'} booked ${row.spots || 1} spot(s) for ${row.event_title}.`,
          href: '/admin#content',
          createdAt: toIsoDate(row.created_at),
          tone: row.status === 'confirmed' ? 'success' : 'warning',
        });
      });

      rideNotes.rows.forEach((row) => {
        notifications.push({
          id: `ride-note-review-${row.id}`,
          type: 'ride_note_review',
          title: 'Ride Note pending review',
          description: `${row.title} from ${row.expert_name || row.expert_email || row.organization_name || 'a contributor'} needs approval.`,
          href: '/admin#content',
          createdAt: toIsoDate(row.updated_at || row.created_at),
          tone: 'warning',
        });
      });
    }

    if (auth.role === 'expert') {
      const [trailRequests, eventJoins, rideRequests, rideNotes, guidedRidePaymentProofs] = await Promise.all([
        pool.query(
          `
          SELECT tir.id, tir.requester_name, tir.requester_email, t.name AS trail_name, tir.created_at
          FROM trail_interest_requests tir
          JOIN trails t ON t.id = tir.trail_id
          WHERE tir.assigned_expert_user_id = $1
            OR (
              tir.assigned_expert_user_id IS NULL
              AND EXISTS (
                SELECT 1
                FROM expert_trails et
                JOIN users associated_guide ON associated_guide.id = et.expert_user_id
                WHERE et.trail_id = tir.trail_id
                  AND et.expert_user_id = $1
                  AND associated_guide.role = 'expert'
                  AND associated_guide.is_verified_expert = TRUE
                  AND COALESCE(associated_guide.is_hidden, FALSE) = FALSE
              )
            )
          ORDER BY tir.created_at DESC
          LIMIT 5
          `,
          [auth.sub]
        ),
        pool.query(
          `
          SELECT ep.id, ep.participant_name, ep.participant_email, ep.joined_at, e.title
          FROM event_participants ep
          JOIN events e ON e.id = ep.event_id
          WHERE e.host_user_id = $1
          ORDER BY ep.joined_at DESC
          LIMIT 5
          `,
          [auth.sub]
        ),
        pool.query(
          `
          SELECT r.id, r.requester_name, r.requester_email, r.status, r.created_at, p.title AS program_title, t.name AS trail_name
          FROM expert_ride_program_requests r
          JOIN expert_ride_programs p ON p.id = r.program_id
          JOIN trails t ON t.id = r.trail_id
          WHERE r.expert_user_id = $1
            AND r.status IN ('pending', 'accepted')
          ORDER BY r.created_at DESC
          LIMIT 5
          `,
          [auth.sub]
        ),
        pool.query(
          `
          SELECT id, title, slug, status, published_at, updated_at, created_at
          FROM ride_notes
          WHERE expert_user_id = $1
            AND author_user_id = $1
            AND status IN ('pending_review', 'published', 'rejected')
          ORDER BY COALESCE(published_at, updated_at, created_at) DESC
          LIMIT 5
          `,
          [auth.sub]
        ),
        pool.query(
          `
          SELECT p.id, p.proof_submitted_at, e.id AS event_id, e.title,
                 u.name AS rider_name, u.email AS rider_email
          FROM payments p
          JOIN bookings b ON b.id = p.booking_id
          JOIN events e ON e.id = b.event_id
          JOIN users u ON u.id = b.user_id
          WHERE e.host_user_id = $1
            AND b.guided_ride_request_id IS NOT NULL
            AND p.status = 'pending'
            AND p.proof_submitted_at IS NOT NULL
          ORDER BY p.proof_submitted_at DESC
          LIMIT 5
          `,
          [auth.sub]
        ),
      ]);

      trailRequests.rows.forEach((row) => {
        notifications.push({
          id: `expert-trail-request-${row.id}`,
          type: 'trail_request',
          title: 'New request for a trail you guide',
          description: `${row.requester_name || row.requester_email || 'A rider'} requested help for ${row.trail_name}.`,
          href: '/experts/me#trail-requests',
          createdAt: toIsoDate(row.created_at),
          tone: 'warning',
        });
      });

      eventJoins.rows.forEach((row) => {
        notifications.push({
          id: `event-join-${row.id}`,
          type: 'event_join',
          title: 'New event participant',
          description: `${row.participant_name || row.participant_email || 'A participant'} joined ${row.title}.`,
          href: '/experts/me#trail-requests',
          createdAt: toIsoDate(row.joined_at),
          tone: 'success',
        });
      });

      rideRequests.rows.forEach((row) => {
        notifications.push({
          id: `expert-ride-request-${row.id}`,
          type: 'ride_program_request',
          title: row.status === 'pending' ? 'Ride request needs response' : 'Accepted ride request is active',
          description: `${row.requester_name || row.requester_email || 'A participant'} requested ${row.program_title || row.trail_name}.`,
          href: '/experts/me#trail-requests',
          createdAt: toIsoDate(row.created_at),
          tone: row.status === 'pending' ? 'warning' : 'info',
        });
      });

      rideNotes.rows.forEach((row) => {
        const status = String(row.status || '');
        notifications.push({
          id: `expert-ride-note-${row.id}-${status}`,
          type: 'ride_note',
          title:
            status === 'published'
              ? 'Ride Note published'
              : status === 'rejected'
                ? 'Ride Note needs changes'
                : 'Ride Note waiting for review',
          description:
            status === 'published'
              ? `${row.title} is now live on Ride Notes.`
              : status === 'rejected'
                ? `${row.title} was not approved yet. Review it from your expert profile.`
                : `${row.title} is in the admin review queue.`,
          href: status === 'published' && row.slug ? `/ride-notes/${row.slug}` : '/experts/me#ride-notes',
          createdAt: toIsoDate(row.published_at || row.updated_at || row.created_at),
          tone: status === 'published' ? 'success' : status === 'rejected' ? 'danger' : 'info',
        });
      });

      guidedRidePaymentProofs.rows.forEach((row) => {
        notifications.push({
          id: `expert-guided-ride-payment-proof-${row.id}-${toIsoDate(row.proof_submitted_at)}`,
          type: 'guided_ride_payment_review',
          title: 'Guided ride payment needs review',
          description: `${row.rider_name || row.rider_email || 'A rider'} submitted payment proof for ${row.title}.`,
          href: `/events/${row.event_id}`,
          createdAt: toIsoDate(row.proof_submitted_at),
          tone: 'warning',
        });
      });
    }

    if (auth.role === 'participant') {
      const [rideRequests, guidedRideRequests, bookings, joinedEvents, trailRequestEvents] = await Promise.all([
        pool.query(
          `
          SELECT r.id, r.status, r.updated_at, r.created_at, p.title AS program_title, u.name AS expert_name
          FROM expert_ride_program_requests r
          JOIN expert_ride_programs p ON p.id = r.program_id
          JOIN users u ON u.id = r.expert_user_id
          WHERE r.requester_user_id = $1
          ORDER BY r.updated_at DESC, r.created_at DESC
          LIMIT 5
          `,
          [auth.sub]
        ),
        pool.query(
          `
          SELECT r.id, r.status, r.updated_at, r.created_at, r.event_id,
                 r.quoted_price_npr, r.group_size, t.name AS trail_name,
                 u.name AS expert_name, b.total_price_npr,
                 EXISTS (SELECT 1 FROM guided_ride_reviews gr WHERE gr.guided_ride_request_id = r.id) AS review_submitted,
                 e.status AS event_status, e.updated_at AS event_updated_at,
                 p.status AS payment_status, p.proof_submitted_at, p.verified_at, p.review_note
          FROM guided_ride_requests r
          JOIN trails t ON t.id = r.trail_id
          JOIN users u ON u.id = r.expert_user_id
          LEFT JOIN events e ON e.id = r.event_id
          LEFT JOIN bookings b ON b.guided_ride_request_id = r.id
          LEFT JOIN LATERAL (
            SELECT status, proof_submitted_at, verified_at, review_note
            FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1
          ) p ON TRUE
          WHERE r.participant_user_id = $1
          ORDER BY r.updated_at DESC, r.created_at DESC
          LIMIT 10
          `,
          [auth.sub]
        ),
        pool.query(
          `
          SELECT b.id, b.status, b.created_at, e.title AS event_title, p.status AS payment_status, p.proof_submitted_at
          FROM bookings b
          JOIN events e ON e.id = b.event_id
          LEFT JOIN LATERAL (
            SELECT status, proof_submitted_at
            FROM payments
            WHERE booking_id = b.id
            ORDER BY created_at DESC
            LIMIT 1
          ) p ON TRUE
          WHERE b.user_id = $1 AND b.guided_ride_request_id IS NULL
          ORDER BY b.created_at DESC
          LIMIT 5
          `,
          [auth.sub]
        ),
        pool.query(
          `
          SELECT ep.id, ep.joined_at, e.title, e.event_date
          FROM event_participants ep
          JOIN events e ON e.id = ep.event_id
          WHERE lower(ep.participant_email) = lower($1)
            AND e.event_date >= NOW()
            AND e.status <> 'cancelled'
            AND e.accepted_trail_request_id IS NULL
          ORDER BY e.event_date ASC
          LIMIT 5
          `,
          [auth.email]
        ),
        pool.query(
          `
          SELECT e.id, e.title, e.event_date, e.status, e.updated_at, e.created_at
          FROM events e
          WHERE e.accepted_trail_request_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM event_participants ep
              WHERE ep.event_id = e.id AND lower(ep.participant_email) = lower($1)
            )
          ORDER BY e.updated_at DESC
          LIMIT 10
          `,
          [auth.email]
        ),
      ]);

      rideRequests.rows.forEach((row) => {
        const status = String(row.status || 'pending');
        notifications.push({
          id: `participant-ride-request-${row.id}`,
          type: 'ride_program_request',
          title: status === 'pending' ? 'Ride request sent' : `Ride request ${status}`,
          description: `${row.program_title} with ${row.expert_name || 'an expert'}.`,
          href: '/participants/me',
          createdAt: toIsoDate(row.updated_at || row.created_at),
          tone: status === 'accepted' ? 'success' : status === 'declined' || status === 'cancelled' ? 'danger' : 'info',
        });
      });

      guidedRideRequests.rows.forEach((row) => {
        const status = String(row.status || 'pending');
        const paymentStatus = String(row.payment_status || 'none');
        const proofSubmittedAt = row.proof_submitted_at ? toIsoDate(row.proof_submitted_at) : '';
        const paymentVerifiedAt = row.verified_at ? toIsoDate(row.verified_at) : '';
        let title = 'Guided ride request sent';
        let description = `Your request for ${row.trail_name} was sent to ${row.expert_name || 'the guide'}.`;
        let tone: NotificationTone = 'info';
        if (status === 'cancelled' || row.event_status === 'cancelled') {
          title = 'Your guided ride was cancelled';
          description = `The guided ride for ${row.trail_name} was cancelled. Contact LocoXperts if you need help with a refund.`;
          tone = 'danger';
        } else if (status === 'quoted') {
          title = 'Your guide sent a quote';
          description = `${row.trail_name}: NPR ${Number(row.quoted_price_npr || 0).toLocaleString()} per rider. Review and accept it in your account.`;
          tone = 'success';
        } else if (status === 'declined') {
          title = 'Your guide declined the request';
          description = `${row.expert_name || 'Your guide'} cannot take your requested ride on ${row.trail_name}.`;
          tone = 'warning';
        } else if (status === 'payment_pending' && row.proof_submitted_at && paymentStatus === 'failed') {
          title = 'Your payment needs another look';
          description = row.review_note || `Your guide could not verify payment for ${row.trail_name}. Review the note and submit proof again.`;
          tone = 'warning';
        } else if (status === 'payment_pending' && row.proof_submitted_at) {
          title = 'Payment proof sent to your guide';
          description = `Your payment for ${row.trail_name} is waiting for guide verification.`;
          tone = 'info';
        } else if (status === 'payment_pending') {
          title = 'Payment needed for your guided ride';
          description = `Your quote for ${row.trail_name} is accepted. Pay and submit proof to continue.`;
          tone = 'warning';
        } else if (status === 'confirmed') {
          title = 'Your guided ride is confirmed';
          description = `Your guide verified payment for ${row.trail_name}. Your ride is confirmed.`;
          tone = 'success';
        } else if (status === 'completed') {
          title = row.review_submitted ? 'Ride feedback submitted' : 'How was your guided ride?';
          description = row.review_submitted
            ? `Thanks for sharing feedback about your ride on ${row.trail_name}.`
            : `Your ride on ${row.trail_name} is complete. Share quick feedback about your guide and experience.`;
          tone = 'success';
        }
        notifications.push({
          id: `participant-guided-ride-${row.id}-${status}-${paymentStatus}-${proofSubmittedAt}-${paymentVerifiedAt}-${Boolean(row.review_submitted)}`,
          type: 'guided_ride',
          title,
          description,
          href: row.event_id ? `/events/${row.event_id}` : '/participants/me#guided-rides',
          createdAt: toIsoDate(row.verified_at || row.proof_submitted_at || row.updated_at || row.created_at),
          tone,
        });
      });

      bookings.rows.forEach((row) => {
        const paymentStatus = String(row.payment_status || 'none');
        const needsPaymentAction = row.status === 'pending' || paymentStatus === 'pending';
        notifications.push({
          id: `participant-booking-${row.id}`,
          type: 'booking',
          title: needsPaymentAction ? 'Booking payment pending' : 'Booking update',
          description: `${row.event_title} is ${row.status}${paymentStatus !== 'none' ? ` / payment ${paymentStatus}` : ''}.`,
          href: '/participants/me',
          createdAt: toIsoDate(row.proof_submitted_at || row.created_at),
          tone: needsPaymentAction ? 'warning' : paymentStatus === 'paid' ? 'success' : 'info',
        });
      });

      trailRequestEvents.rows.forEach((row) => {
        const cancelled = row.status === 'cancelled';
        notifications.push({
          id: `participant-trail-request-event-${row.id}-${row.status}`,
          type: 'trail_request',
          title: cancelled ? 'Your requested ride was cancelled' : 'Your trail request was accepted',
          description: cancelled
            ? `The ride created for your trail request, ${row.title}, was cancelled by its organizer.`
            : `A guide created ${row.title} for your trail request. You were added to the ride.`,
          href: `/events/${row.id}`,
          createdAt: toIsoDate(cancelled ? row.updated_at : row.created_at),
          tone: cancelled ? 'danger' : 'success',
        });
      });

      joinedEvents.rows.forEach((row) => {
        notifications.push({
          id: `participant-event-${row.id}`,
          type: 'event',
          title: 'Upcoming joined event',
          description: `${row.title} is scheduled soon.`,
          href: '/participants/me',
          createdAt: toIsoDate(row.event_date || row.joined_at),
          tone: 'info',
        });
      });
    }

    if (auth.role !== 'admin') {
      const organizationItems = await pool.query(
        `
        SELECT om.id, om.role, om.created_at, o.name
        FROM organization_members om
        JOIN organizations o ON o.id = om.organization_id
        WHERE om.user_id = $1
          AND om.status = 'active'
          AND o.is_active = TRUE
        ORDER BY om.created_at DESC
        LIMIT 3
        `,
        [auth.sub]
      );

      organizationItems.rows.forEach((row) => {
        notifications.push({
          id: `organization-access-${row.id}`,
          type: 'organization',
          title: 'Organization access active',
          description: `You can manage ${row.name} as ${String(row.role).replace('org_', '')}.`,
          href: '/organizations/me',
          createdAt: toIsoDate(row.created_at),
          tone: 'info',
        });
      });
    }

    const notificationState = await applyNotificationReceipts(auth.sub, notifications);

    return NextResponse.json(
      {
        notifications: notificationState.notifications,
        unreadCount: notificationState.unreadCount,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return NextResponse.json({ error: 'Failed to fetch notifications' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || '').trim();
    const notificationIds = normalizeNotificationIds(
      body.notification_ids || (body.notification_id ? [body.notification_id] : [])
    );

    if (!['mark_read', 'mark_unread', 'dismiss'].includes(action) || notificationIds.length === 0) {
      return NextResponse.json(
        { error: 'A valid notification action and at least one notification id are required.' },
        { status: 400 }
      );
    }

    if (action === 'mark_read') {
      await pool.query(
        `
        INSERT INTO notification_receipts (user_id, notification_id, read_at, dismissed_at)
        SELECT $1::uuid, unnest($2::text[]), NOW(), NULL
        ON CONFLICT (user_id, notification_id) DO UPDATE SET
          read_at = NOW(),
          dismissed_at = NULL,
          updated_at = NOW()
        `,
        [auth.sub, notificationIds]
      );
    } else if (action === 'mark_unread') {
      await pool.query(
        `
        INSERT INTO notification_receipts (user_id, notification_id, read_at, dismissed_at)
        SELECT $1::uuid, unnest($2::text[]), NULL, NULL
        ON CONFLICT (user_id, notification_id) DO UPDATE SET
          read_at = NULL,
          dismissed_at = NULL,
          updated_at = NOW()
        `,
        [auth.sub, notificationIds]
      );
    } else {
      await pool.query(
        `
        INSERT INTO notification_receipts (user_id, notification_id, read_at, dismissed_at)
        SELECT $1::uuid, unnest($2::text[]), NOW(), NOW()
        ON CONFLICT (user_id, notification_id) DO UPDATE SET
          read_at = NOW(),
          dismissed_at = NOW(),
          updated_at = NOW()
        `,
        [auth.sub, notificationIds]
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating notifications:', error);
    return NextResponse.json({ error: 'Failed to update notifications' }, { status: 500 });
  }
}
