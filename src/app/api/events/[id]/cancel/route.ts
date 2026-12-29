import { NextRequest, NextResponse } from 'next/server';
import { revalidatePublicEventCount } from '@/lib/revalidate-public-events';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { sendEmailSafe } from '@/lib/email';
import { sendPushToUserIds } from '@/lib/push';
import { buildBrandedEmail, getAppUrl } from '@/lib/email-templates';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const limited = await rateLimit(_request, 'event-cancel', 5, 60);
    if (limited) return limited;

    const auth = getAuthFromRequest(_request);
    if (!auth || (auth.role !== 'admin' && auth.role !== 'expert')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: eventId } = await params;
    const client = await pool.connect();
    let cancellationRecipients: Array<{ email: string; name: string | null }> = [];
    let cancellationUserIds: string[] = [];
    let cancelledEventTitle = '';
    let didCancel = false;
    try {
      await client.query('BEGIN');
      const eventRes = await client.query(
        'SELECT id, host_user_id, status, title FROM events WHERE id = $1 FOR UPDATE',
        [eventId]
      );
      const event = eventRes.rows[0];
      if (!event) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Event not found' }, { status: 404 });
      }

      const canCancel = auth.role === 'admin' || event.host_user_id === auth.sub;
      if (!canCancel) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      if (event.status !== 'cancelled') {
        const recipients = await client.query(
          `SELECT DISTINCT ON (LOWER(email)) email, name
           FROM (
             SELECT ep.participant_email AS email, ep.participant_name AS name
             FROM event_participants ep
             WHERE ep.event_id = $1
             UNION ALL
             SELECT u.email, u.name
             FROM bookings b
             JOIN users u ON u.id = b.user_id
             WHERE b.event_id = $1 AND b.status <> 'cancelled'
           ) rider_contacts
           WHERE email IS NOT NULL AND BTRIM(email) <> ''
           ORDER BY LOWER(email), name NULLS LAST`,
          [eventId]
        );
        cancellationRecipients = recipients.rows;
        const participantUsers = await client.query(
          `SELECT DISTINCT user_id FROM (
             SELECT user_id FROM bookings WHERE event_id = $1 AND status <> 'cancelled'
             UNION
             SELECT u.id AS user_id
             FROM event_participants ep
             JOIN users u ON LOWER(u.email) = LOWER(ep.participant_email)
             WHERE ep.event_id = $1
           ) ride_users`,
          [eventId]
        );
        cancellationUserIds = participantUsers.rows.map((row) => String(row.user_id)).filter(Boolean);
        cancelledEventTitle = event.title;
        await client.query(
          `UPDATE events
           SET status = 'cancelled', updated_at = NOW()
           WHERE id = $1`,
          [eventId]
        );
        await client.query(
          `UPDATE guided_ride_requests
           SET status = 'cancelled', updated_at = NOW()
           WHERE event_id = $1 AND status IN ('payment_pending', 'confirmed')`,
          [eventId]
        );
        didCancel = true;
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    if (didCancel && cancellationRecipients.length > 0) {
      const appUrl = getAppUrl();
      await Promise.allSettled(
        cancellationRecipients.map(async ({ email, name }) => {
          const emailPayload = buildBrandedEmail({
            subject: `Event cancelled: ${cancelledEventTitle}`,
            appUrl,
            headline: 'This event has been cancelled',
            subhead: cancelledEventTitle,
            greetingName: name || undefined,
            bodyHtml:
              'The guide has cancelled this event. Registration has closed.' +
              '<br/><br/>If you paid to attend, contact the event organizer to confirm refund arrangements. This notice does not process a refund.',
            bodyText:
              'The guide has cancelled this event. Registration has closed.\n\n' +
              'If you paid to attend, contact the event organizer to confirm refund arrangements. This notice does not process a refund.',
            ctas: [{ label: 'View event details', href: `${appUrl}/events/${eventId}`, variant: 'primary' }],
          });
          await sendEmailSafe({
            to: email,
            ...emailPayload,
            dedupeKey: `event-cancelled:${eventId}:${email.toLowerCase()}`,
          });
        })
      );
    }

    if (didCancel && cancellationUserIds.length > 0) {
      await sendPushToUserIds(cancellationUserIds, {
        title: 'Your ride was cancelled',
        body: `${cancelledEventTitle} was cancelled by the organizer.`,
        url: `/events/${eventId}`,
      }).catch((error) => console.error('Failed to send event cancellation push:', error));
    }

    if (didCancel) revalidatePublicEventCount();
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Error cancelling event:', error);
    return NextResponse.json(
      { error: 'Failed to cancel event' },
      { status: 500 }
    );
  }
}
