import { unstable_cache } from 'next/cache';
import { NextResponse } from 'next/server';
import pool from '@/lib/db';

// Only the public aggregate is cached. Booking and account data stay uncached.
const getUpcomingEventCount = unstable_cache(
  async () => {
    const result = await pool.query(
      `SELECT COUNT(*)::int AS count FROM events
       WHERE event_date >= NOW()
         AND COALESCE(status, 'published') = 'published'
         AND COALESCE(is_private, FALSE) = FALSE`
    );
    return Number(result.rows[0]?.count ?? 0);
  },
  ['public-upcoming-event-count'],
  { revalidate: 300, tags: ['public-event-count'] }
);

export async function GET() {
  try {
    const count = await getUpcomingEventCount();
    return NextResponse.json({ count }, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60' },
    });
  } catch {
    return NextResponse.json({ error: 'Unable to load event count' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
