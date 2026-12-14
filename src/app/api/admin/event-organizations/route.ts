import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  try {
    const auth = getAuthFromRequest(request);
    if (!auth || auth.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const hostUserId = (request.nextUrl.searchParams.get('host_user_id') || '').trim();
    if (!UUID_REGEX.test(hostUserId)) {
      return NextResponse.json({ error: 'A valid guide host is required.' }, { status: 400 });
    }

    const result = await pool.query(
      `SELECT o.id, o.name, o.is_verified
       FROM organization_members om
       JOIN organizations o ON o.id = om.organization_id
       JOIN users u ON u.id = om.user_id
       WHERE om.user_id = $1
         AND om.status = 'active'
         AND om.role IN ('org_owner', 'org_admin', 'org_editor')
         AND o.is_active = TRUE
         AND o.is_verified = TRUE
         AND u.role = 'expert'
         AND u.is_verified_expert = TRUE
         AND COALESCE(u.is_hidden, FALSE) = FALSE
       ORDER BY o.name ASC`,
      [hostUserId]
    );

    return NextResponse.json({ organizations: result.rows }, { status: 200 });
  } catch (error) {
    console.error('Error fetching event organizations for admin:', error);
    return NextResponse.json({ error: 'Failed to load organizations for this guide.' }, { status: 500 });
  }
}
