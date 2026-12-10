import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest, setAuthCookie, signAuthToken } from '@/lib/auth';

function isSameOriginRequest(request: NextRequest) {
  const origin = request.headers.get('origin');
  return Boolean(origin && origin === request.nextUrl.origin);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Request origin could not be verified.' }, { status: 403 });
  }

  const auth = getAuthFromRequest(request);
  const switchSession = auth?.accountSwitch;
  if (!auth || !switchSession) {
    return NextResponse.json({ error: 'No active account switch was found.' }, { status: 401 });
  }

  const adminResult = await pool.query(
    'SELECT id, email, role FROM users WHERE id = $1 LIMIT 1',
    [switchSession.adminSub]
  );
  const admin = adminResult.rows[0];
  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ error: 'The original admin account is no longer available.' }, { status: 403 });
  }

  const ended = await pool.query(
    `
      UPDATE admin_account_switch_sessions
      SET ended_at = NOW()
      WHERE id = $1
        AND admin_user_id = $2
        AND target_user_id = $3
        AND ended_at IS NULL
        AND expires_at > NOW()
      RETURNING id
    `,
    [switchSession.sessionId, admin.id, auth.sub]
  );
  if (ended.rows.length !== 1) {
    return NextResponse.json({ error: 'The account switch has expired or already ended.' }, { status: 401 });
  }

  const response = NextResponse.json({ success: true });
  setAuthCookie(
    response,
    signAuthToken({ sub: admin.id, role: 'admin', email: admin.email })
  );
  return response;
}
