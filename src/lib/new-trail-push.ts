import pool from '@/lib/db';
import { getNewTrailRegion } from '@/lib/new-trail-push-preferences';

type PublishedTrail = {
  id: string;
  slug?: string | null;
  name: string;
  location?: string | null;
  status: string;
  is_hidden?: boolean | null;
};

export async function notifyNewPublicTrail(trail: PublishedTrail) {
  if (trail.status !== 'approved' || trail.is_hidden) return;
  try {
    const claim = await pool.query(
      'INSERT INTO new_trail_push_publications (trail_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING trail_id',
      [trail.id]
    );
    if (!claim.rows.length) return;

    const region = getNewTrailRegion(trail.location || '');
    const recipients = await pool.query(
      `SELECT p.user_id
       FROM new_trail_push_preferences p
       WHERE (cardinality(p.regions) = 0 OR $1::text = ANY(p.regions))
         AND EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = p.user_id)`,
      [region]
    );
    const { sendPushToUserIds } = await import('@/lib/push');
    await sendPushToUserIds(recipients.rows.map((row: { user_id: string }) => row.user_id), {
      title: 'New trail on LocoXperts',
      body: trail.location ? `${trail.name} · ${trail.location}` : trail.name,
      url: `/trails/${encodeURIComponent(trail.slug || trail.id)}`,
    });
  } catch (error) {
    // A notification failure must never prevent a trail from being published.
    console.error('Failed to notify about a new public trail:', error);
  }
}

export async function notifyAdminsOfPendingTrail(name: string) {
  try {
    const admins = await pool.query("SELECT id FROM users WHERE role = 'admin'");
    const { sendPushToUserIds } = await import('@/lib/push');
    await sendPushToUserIds(admins.rows.map((row: { id: string }) => row.id), {
      title: 'Trail approval needed',
      body: `${name} is waiting for review.`,
      url: '/admin',
    });
  } catch (error) {
    console.error('Failed to notify admins about a pending trail:', error);
  }
}
