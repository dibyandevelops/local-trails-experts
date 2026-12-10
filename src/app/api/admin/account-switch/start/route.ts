import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import {
  ACCOUNT_SWITCH_TTL_SECONDS,
  getAuthFromRequest,
  setAuthCookie,
  signAuthToken,
} from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';

function isSameOriginRequest(request: NextRequest) {
  const origin = request.headers.get('origin');
  return Boolean(origin && origin === request.nextUrl.origin);
}

export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, 'admin-account-switch-start', 10, 60);
  if (limited) return limited;
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Request origin could not be verified.' }, { status: 403 });
  }

  const auth = getAuthFromRequest(request);
  if (!auth || auth.accountSwitch) {
    return NextResponse.json({ error: 'Admin sign in is required.' }, { status: 401 });
  }

  let body: { targetUserId?: unknown; mode?: unknown; reason?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Enter the account and session mode.' }, { status: 400 });
  }

  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  const mode = body.mode === 'preview' || body.mode === 'action' ? body.mode : null;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!targetUserId || !mode || reason.length < 8 || reason.length > 500) {
    return NextResponse.json(
      { error: 'Choose a guide or rider, select a mode, and enter a reason of 8–500 characters.' },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const adminResult = await client.query(
      'SELECT id, email, role FROM users WHERE id = $1 FOR SHARE',
      [auth.sub]
    );
    const admin = adminResult.rows[0];
    if (!admin || admin.role !== 'admin') {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Current admin access is required.' }, { status: 403 });
    }

    const targetResult = await client.query(
      'SELECT id, name, email, role FROM users WHERE id = $1 FOR SHARE',
      [targetUserId]
    );
    const target = targetResult.rows[0];
    if (!target || !['expert', 'participant'].includes(target.role)) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Choose an existing guide or rider account.' }, { status: 404 });
    }

    const sessionId = randomUUID();
    const token = signAuthToken(
      {
        sub: target.id,
        role: target.role,
        email: target.email,
        accountSwitch: {
          sessionId,
          adminSub: admin.id,
          mode,
          targetName: target.name?.trim() || target.email,
        },
      },
      ACCOUNT_SWITCH_TTL_SECONDS
    );

    await client.query(
      `
        INSERT INTO admin_account_switch_sessions (
          id, admin_user_id, target_user_id, mode, reason, expires_at
        ) VALUES ($1, $2, $3, $4, $5, NOW() + ($6 * INTERVAL '1 second'))
      `,
      [sessionId, admin.id, target.id, mode, reason, ACCOUNT_SWITCH_TTL_SECONDS]
    );
    await client.query('COMMIT');

    const response = NextResponse.json({
      success: true,
      target: { id: target.id, name: target.name, email: target.email, role: target.role },
      accountSwitch: { mode, expiresInSeconds: ACCOUNT_SWITCH_TTL_SECONDS },
    });
    setAuthCookie(response, token, ACCOUNT_SWITCH_TTL_SECONDS);
    return response;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('Unable to start admin account switch:', error);
    return NextResponse.json({ error: 'Could not start the account switch.' }, { status: 500 });
  } finally {
    client.release();
  }
}
