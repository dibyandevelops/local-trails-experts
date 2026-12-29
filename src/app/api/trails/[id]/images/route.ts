import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';

const PUBLIC_IMAGE_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limited = await rateLimit(request, 'trail-images', 60, 60);
  if (limited) return limited;

  try {
    const { id } = await params;
    const result = await pool.query(
      `SELECT id, image_url, trail_images, status, is_hidden, submitted_by_user_id
       FROM trails
       WHERE id::text = $1 OR slug = $1
       ORDER BY CASE WHEN id::text = $1 THEN 0 ELSE 1 END
       LIMIT 1`,
      [id]
    );
    const trail = result.rows[0];
    if (!trail) return NextResponse.json({ error: 'Trail not found.' }, { status: 404 });

    let role: string | undefined;
    const auth = getAuthFromRequest(request);
    if (auth?.sub) {
      const user = await pool.query('SELECT role FROM users WHERE id = $1 LIMIT 1', [auth.sub]);
      role = user.rows[0]?.role;
    }
    const canViewUnpublished = role === 'admin' || Boolean(auth?.sub && trail.submitted_by_user_id === auth.sub);
    if ((trail.status !== 'approved' || trail.is_hidden) && !canViewUnpublished) {
      return NextResponse.json({ error: 'Trail not found.' }, { status: 404 });
    }

    const images = Array.from(
      new Set(
        [trail.image_url, ...(Array.isArray(trail.trail_images) ? trail.trail_images : [])]
          .filter((image): image is string => typeof image === 'string' && Boolean(image.trim()))
      )
    );
    return NextResponse.json(
      { images },
      { status: 200, headers: canViewUnpublished ? undefined : PUBLIC_IMAGE_CACHE_HEADERS }
    );
  } catch (error) {
    console.error('Error fetching trail images:', error);
    return NextResponse.json({ error: 'Failed to load trail photos.' }, { status: 500 });
  }
}
