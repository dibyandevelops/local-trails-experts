import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const currentAdmin = await pool.query(
      'SELECT role FROM users WHERE id = $1 LIMIT 1',
      [auth.sub]
    );
    if (currentAdmin.rows[0]?.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
    }

    const result = await pool.query(
      `
        SELECT
          s.id,
          s.admin_user_id,
          admin_user.name AS admin_name,
          admin_user.email AS admin_email,
          s.target_user_id,
          target_user.name AS target_name,
          target_user.email AS target_email,
          target_user.role AS target_role,
          s.mode,
          s.reason,
          s.started_at,
          s.expires_at,
          s.ended_at,
          COUNT(a.id)::int AS action_attempt_count,
          COUNT(a.id) FILTER (WHERE a.decision <> 'allowed')::int AS blocked_action_count
        FROM admin_account_switch_sessions s
        LEFT JOIN users admin_user ON admin_user.id = s.admin_user_id
        LEFT JOIN users target_user ON target_user.id = s.target_user_id
        LEFT JOIN admin_account_switch_actions a ON a.session_id = s.id
        GROUP BY s.id, admin_user.name, admin_user.email, target_user.name, target_user.email, target_user.role
        ORDER BY s.started_at DESC
        LIMIT 50
      `
    );

    return NextResponse.json(
      { sessions: result.rows },
      { status: 200, headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Error fetching account switch audit:', error);
    return NextResponse.json({ error: 'Failed to load account switch audit.' }, { status: 500 });
  }
}
