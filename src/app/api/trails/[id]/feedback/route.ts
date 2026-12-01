import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { parseGPX } from '@/lib/gpx-parser';
import { rateLimit } from '@/lib/rate-limit';

const MAX_GPX_BYTES = 2 * 1024 * 1024;
const REPORT_TYPES = new Set(['condition', 'hazard', 'route_correction', 'trail_details']);

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await pool.query(
      `
      SELECT id, report_type, details, observed_at, status, created_at
      FROM trail_feedback_reports
      WHERE trail_id = $1
        AND created_at >= NOW() - INTERVAL '14 days'
        AND (
          status = 'verified'
          OR (status = 'pending' AND report_type IN ('condition', 'hazard'))
        )
      ORDER BY created_at DESC
      LIMIT 15
      `,
      [id]
    );
    return NextResponse.json({ reports: result.rows });
  } catch (error) {
    console.error('Error fetching trail feedback:', error);
    return NextResponse.json({ error: 'Failed to fetch trail feedback' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limited = await rateLimit(request, 'trail-feedback-create', 6, 60);
  if (limited) return limited;

  try {
    const auth = getAuthFromRequest(request);
    if (!auth) return NextResponse.json({ error: 'Sign in to send trail feedback.' }, { status: 401 });

    const user = await pool.query('SELECT role FROM users WHERE id = $1 LIMIT 1', [auth.sub]);
    if (!['participant', 'expert', 'admin'].includes(user.rows[0]?.role)) {
      return NextResponse.json({ error: 'Your account could not be verified.' }, { status: 403 });
    }

    const { id: trailId } = await params;
    const trail = await pool.query("SELECT id FROM trails WHERE id = $1 AND status = 'approved' AND COALESCE(is_hidden, FALSE) = FALSE LIMIT 1", [trailId]);
    if (!trail.rows.length) return NextResponse.json({ error: 'Trail not found.' }, { status: 404 });

    const length = Number(request.headers.get('content-length') || 0);
    if (length > MAX_GPX_BYTES * 2) {
      return NextResponse.json({ error: 'Upload is too large. Keep GPX files under 2 MB.' }, { status: 413 });
    }

    const form = await request.formData();
    const type = String(form.get('report_type') || '');
    const details = String(form.get('details') || '').trim();
    const observedAt = String(form.get('observed_at') || '').trim();
    if (!REPORT_TYPES.has(type)) {
      return NextResponse.json({ error: 'Choose a feedback type.' }, { status: 400 });
    }
    if (details.length < 10 || details.length > 2000) {
      return NextResponse.json({ error: 'Add 10 to 2,000 characters of detail.' }, { status: 400 });
    }
    let observedDate: string | null = null;
    if (observedAt) {
      const parsed = new Date(`${observedAt}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(observedAt) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== observedAt) {
        return NextResponse.json({ error: 'Enter a valid date.' }, { status: 400 });
      }
      const todayInKathmandu = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());
      if (observedAt > todayInKathmandu) {
        return NextResponse.json({ error: 'The observation date cannot be in the future.' }, { status: 400 });
      }
      observedDate = observedAt;
    }
    if (['condition', 'hazard'].includes(type) && !observedDate) {
      return NextResponse.json({ error: 'Add the date you observed this condition.' }, { status: 400 });
    }

    let routeData: Awaited<ReturnType<typeof parseGPX>> | null = null;
    let distanceKm: number | null = null;
    let elevationGainM: number | null = null;
    let estimatedTimeHours: number | null = null;
    if (type === 'route_correction') {
      const file = form.get('gpx_file');
      if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.gpx')) {
        return NextResponse.json({ error: 'Upload the corrected route as a .gpx file.' }, { status: 400 });
      }
      if (file.size > MAX_GPX_BYTES) {
        return NextResponse.json({ error: 'GPX files must be smaller than 2 MB.' }, { status: 413 });
      }
      routeData = await parseGPX(await file.text());
      if (routeData.coordinates.length < 2 || routeData.coordinates.length > 30_000 || routeData.totalDistance <= 0) {
        return NextResponse.json({ error: 'The GPX needs a valid route with 2 to 30,000 points.' }, { status: 400 });
      }
      distanceKm = Number(routeData.totalDistance.toFixed(2));
      elevationGainM = Math.round(routeData.elevationGain);
      estimatedTimeHours = Number((distanceKm / 10 + elevationGainM / 600).toFixed(2));
    }

    const result = await pool.query(
      `
      INSERT INTO trail_feedback_reports (
        trail_id, submitted_by_user_id, report_type, details, observed_at,
        proposed_route_data, proposed_distance_km,
        proposed_elevation_gain_m, proposed_estimated_time_hours
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)
      RETURNING id, report_type, status, created_at
      `,
      [trailId, auth.sub, type, details, observedDate, routeData ? JSON.stringify(routeData) : null, distanceKm, elevationGainM, estimatedTimeHours]
    );
    return NextResponse.json({ report: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error('Error submitting trail feedback:', error);
    return NextResponse.json({ error: 'Failed to submit trail feedback.' }, { status: 500 });
  }
}
