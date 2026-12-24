import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { isNewTrailRegion } from '@/lib/new-trail-push-preferences';

export async function GET(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const result = await pool.query(
      'SELECT regions FROM new_trail_push_preferences WHERE user_id = $1',
      [auth.sub]
    );
    return NextResponse.json({ enabled: result.rows.length > 0, regions: result.rows[0]?.regions || [] });
  } catch (error) {
    console.error('Failed to load new trail push preferences:', error);
    return NextResponse.json({ error: 'Could not load preferences.' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.enabled !== 'boolean' || !Array.isArray(body.regions) ||
    !body.regions.every(isNewTrailRegion)) {
    return NextResponse.json({ error: 'Invalid preferences.' }, { status: 400 });
  }
  const regions = Array.from(new Set<string>(body.regions));
  try {
    if (body.enabled) {
      await pool.query(
        `INSERT INTO new_trail_push_preferences (user_id, regions) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET regions = EXCLUDED.regions, updated_at = NOW()`,
        [auth.sub, regions]
      );
    } else {
      await pool.query('DELETE FROM new_trail_push_preferences WHERE user_id = $1', [auth.sub]);
    }
    return NextResponse.json({ enabled: body.enabled, regions: body.enabled ? regions : [] });
  } catch (error) {
    console.error('Failed to save new trail push preferences:', error);
    return NextResponse.json({ error: 'Could not save preferences.' }, { status: 500 });
  }
}
