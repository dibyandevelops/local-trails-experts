import { createHash, randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { sendEmailSafe } from '@/lib/email';
import { buildPasswordResetEmail, getAppUrl } from '@/lib/email-templates';

function isSameOriginRequest(request: NextRequest) {
  return request.headers.get('origin') === request.nextUrl.origin;
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limited = await rateLimit(request, 'admin-user-password', 5, 60);
  if (limited) return limited;
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Request origin could not be verified.' }, { status: 403 });
  }

  const auth = getAuthFromRequest(request);
  if (!auth || auth.role !== 'admin' || auth.accountSwitch) {
    return NextResponse.json({ error: 'Admin sign in is required.' }, { status: 401 });
  }

  const { id: targetUserId } = await params;
  if (!targetUserId || targetUserId === auth.sub) {
    return NextResponse.json({ error: 'Choose a guide or rider account.' }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const action = body?.action === 'set_password' || body?.action === 'send_reset_link'
    ? body.action
    : null;
  if (!action) {
    return NextResponse.json({ error: 'Choose a password action.' }, { status: 400 });
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  if (action === 'set_password' && (
    password.length < 8 ||
    !/\d/.test(password) ||
    Buffer.byteLength(password, 'utf8') > 72
  )) {
    return NextResponse.json(
      { error: 'Password must be at least 8 characters, include a number, and be no longer than 72 UTF-8 bytes.' },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  let target: { id: string; name: string | null; email: string; role: string } | undefined;
  let resetToken: string | undefined;
  let actionAuditId: string | undefined;
  try {
    await client.query('BEGIN');
    const adminResult = await client.query(
      'SELECT id, role FROM users WHERE id = $1 FOR SHARE',
      [auth.sub]
    );
    if (adminResult.rows[0]?.role !== 'admin') {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Current admin access is required.' }, { status: 403 });
    }

    const targetResult = await client.query(
      'SELECT id, name, email, role FROM users WHERE id = $1 FOR SHARE',
      [targetUserId]
    );
    target = targetResult.rows[0];
    if (!target || !['expert', 'participant'].includes(target.role)) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Guide or rider account not found.' }, { status: 404 });
    }

    if (action === 'set_password') {
      const passwordHash = await bcrypt.hash(password, 10);
      await client.query(
        'UPDATE users SET password_hash = $1, password_updated_at = NOW(), updated_at = NOW() WHERE id = $2',
        [passwordHash, target.id]
      );
      await client.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
        [target.id]
      );
    } else {
      resetToken = randomBytes(32).toString('hex');
      await client.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
        [target.id]
      );
      await client.query(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, requested_ip, user_agent) VALUES ($1, $2, NOW() + INTERVAL \'1 hour\', $3, $4)',
        [
          target.id,
          hashToken(resetToken),
          request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
          request.headers.get('user-agent') || null,
        ]
      );
    }

    const auditResult = await client.query(
      'INSERT INTO admin_password_actions (admin_user_id, target_user_id, action, result) VALUES ($1, $2, $3, $4) RETURNING id',
      [auth.sub, target.id, action, action === 'set_password' ? 'completed' : 'pending']
    );
    actionAuditId = auditResult.rows[0]?.id;
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('Admin password action failed:', error);
    return NextResponse.json({ error: 'Could not complete the password action.' }, { status: 500 });
  } finally {
    client.release();
  }

  if (action === 'send_reset_link' && resetToken && target && actionAuditId) {
    const appUrl = getAppUrl();
    const resetUrl = appUrl + '/reset-password?token=' + encodeURIComponent(resetToken);
    const email = buildPasswordResetEmail({ appUrl, resetUrl, name: target.name });
    const emailResult = await sendEmailSafe({
      to: target.email,
      ...email,
      dedupeKey: 'admin-password-reset:' + target.id + ':' + actionAuditId,
    });

    await pool.query(
      'UPDATE admin_password_actions SET result = $2 WHERE id = $1',
      [actionAuditId, emailResult.sent ? 'email_sent' : 'email_failed']
    );
    if (!emailResult.sent) {
      await pool.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
        [target.id]
      );
      return NextResponse.json(
        { error: 'The reset email could not be sent. Check email delivery settings and try again.' },
        { status: 503 }
      );
    }

    return NextResponse.json({ success: true, action, email: target.email }, { status: 200 });
  }

  return NextResponse.json({ success: true, action }, { status: 200 });
}
