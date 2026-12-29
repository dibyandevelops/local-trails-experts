import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { revalidatePublicTrailPages } from '@/lib/revalidate-public-trail-pages';

async function requireAdmin(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth) return null;
  const result = await pool.query('SELECT role FROM users WHERE id = $1 LIMIT 1', [auth.sub]);
  return result.rows[0]?.role === 'admin' ? auth : null;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const result = await pool.query(
      `
      SELECT
        r.id, r.trail_id, r.report_type, r.details, r.observed_at, r.status,
        r.proposed_route_data, r.proposed_distance_km, r.proposed_elevation_gain_m,
        r.proposed_estimated_time_hours, r.created_at,
        t.name AS trail_name, t.slug AS trail_slug, t.route_data AS current_route_data,
        u.name AS submitted_by_name, u.email AS submitted_by_email
      FROM trail_feedback_reports r
      JOIN trails t ON t.id = r.trail_id
      JOIN users u ON u.id = r.submitted_by_user_id
      WHERE r.status IN ('pending', 'verified')
      ORDER BY CASE WHEN r.report_type = 'hazard' THEN 0 ELSE 1 END, r.created_at ASC
      LIMIT 50
      `
    );
    const simplifyRoute = (value: unknown) => {
      let route = value;
      if (typeof route === 'string') {
        try { route = JSON.parse(route); } catch { return null; }
      }
      if (!route || typeof route !== 'object' || !Array.isArray((route as { coordinates?: unknown }).coordinates)) return null;
      const coordinates = (route as { coordinates: Array<{ latitude?: number; longitude?: number }> }).coordinates;
      const stride = Math.max(1, Math.ceil(coordinates.length / 120));
      return { coordinates: coordinates.filter((_, index) => index % stride === 0 || index === coordinates.length - 1) };
    };
    const reports = result.rows.map((row) => ({
      ...row,
      proposed_route_data: simplifyRoute(row.proposed_route_data),
      current_route_data: simplifyRoute(row.current_route_data),
    }));
    return NextResponse.json({ reports });
  } catch (error) {
    console.error('Error loading trail feedback queue:', error);
    return NextResponse.json({ error: 'Failed to load trail feedback.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null) as { id?: string; action?: string; note?: string } | null;
  const id = body?.id?.trim();
  const action = body?.action;
  if (!id || !['approve', 'verify', 'resolve', 'reject'].includes(action || '')) {
    return NextResponse.json({ error: 'Choose a valid feedback action.' }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const reportResult = await client.query(
      `SELECT * FROM trail_feedback_reports WHERE id = $1 FOR UPDATE`,
      [id]
    );
    const report = reportResult.rows[0];
    if (!report) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Feedback report not found.' }, { status: 404 });
    }
    if ((action === 'resolve' && report.status !== 'verified') || (action !== 'resolve' && report.status !== 'pending')) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'This feedback has already been reviewed.' }, { status: 409 });
    }

    let status: string;
    if (action === 'reject') status = 'rejected';
    else if (action === 'resolve') status = 'resolved';
    else if (action === 'verify' && report.report_type !== 'route_correction') status = 'verified';
    else if (action === 'approve' && report.report_type === 'route_correction') status = 'applied';
    else {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'That action is not available for this feedback type.' }, { status: 400 });
    }

    if (status === 'applied') {
      await client.query(
        `
        UPDATE trails
        SET route_data = $1::jsonb,
            distance_km = $2,
            elevation_gain_m = $3,
            estimated_time_hours = $4,
            updated_at = NOW()
        WHERE id = $5
        `,
        [JSON.stringify(report.proposed_route_data), report.proposed_distance_km, report.proposed_elevation_gain_m, report.proposed_estimated_time_hours, report.trail_id]
      );
    }
    if (status === 'verified' && report.report_type === 'hazard') {
      await client.query(
        `UPDATE trails SET is_hazardous = TRUE, hazard_note = $1, updated_at = NOW() WHERE id = $2`,
        [String(report.details).slice(0, 500), report.trail_id]
      );
    }
    if (status === 'resolved' && report.report_type === 'hazard') {
      await client.query(
        `UPDATE trails SET is_hazardous = FALSE, hazard_note = NULL, updated_at = NOW() WHERE id = $1 AND is_hazardous = TRUE AND hazard_note = $2`,
        [report.trail_id, String(report.details).slice(0, 500)]
      );
    }

    const moderatorNote = typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) || null : null;
    await client.query(
      `
      UPDATE trail_feedback_reports
      SET status = $1, moderated_by_user_id = $2, moderated_at = NOW(),
          moderator_note = $3, updated_at = NOW()
      WHERE id = $4
      `,
      [status, admin.sub, moderatorNote, id]
    );
    await client.query('COMMIT');
    revalidatePublicTrailPages();
    return NextResponse.json({ status });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('Error moderating trail feedback:', error);
    return NextResponse.json({ error: 'Failed to update trail feedback.' }, { status: 500 });
  } finally {
    client.release();
  }
}
