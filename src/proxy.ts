import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE_NAME, clearAuthCookie, verifyAuthToken } from '@/lib/auth';
import { getAccountSwitchDecision, isAccountSwitchControlPath, isUnsafeHttpMethod } from '@/lib/account-switch-policy';
import type { AuthTokenPayload } from '@/lib/auth';

const SUBDOMAIN_HOME: Record<string, string> = {
  'services.locoxperts.com': '/services',
  'trails.locoxperts.com': '/trails',
};

function isStaticRequest(pathname: string) {
  return pathname.startsWith('/_next/') || pathname.startsWith('/icons/') || /\.(?:png|jpg|jpeg|webp|svg|ico|css|js|woff2?)$/i.test(pathname);
}

async function recordAccountSwitchRequest(
  auth: AuthTokenPayload,
  request: NextRequest,
  decision: 'allowed' | 'blocked_read_only' | 'blocked_sensitive'
) {
  const session = auth.accountSwitch;
  if (!session) return;
  const { default: pool } = await import('@/lib/db');
  await pool.query(
    `
      INSERT INTO admin_account_switch_actions (session_id, method, path, decision)
      VALUES ($1, $2, $3, $4)
    `,
    [session.sessionId, request.method.toUpperCase(), request.nextUrl.pathname.slice(0, 1000), decision]
  );
}

async function isActiveAccountSwitch(auth: AuthTokenPayload) {
  const session = auth.accountSwitch;
  if (!session) return false;
  const { default: pool } = await import('@/lib/db');
  const result = await pool.query(
    `
      SELECT 1
      FROM admin_account_switch_sessions s
      JOIN users admin_user ON admin_user.id = s.admin_user_id
      JOIN users target_user ON target_user.id = s.target_user_id
      WHERE s.id = $1
        AND s.admin_user_id = $2
        AND s.target_user_id = $3
        AND s.mode = $4
        AND s.ended_at IS NULL
        AND s.expires_at > NOW()
        AND admin_user.role = 'admin'
        AND target_user.role = $5
      LIMIT 1
    `,
    [session.sessionId, session.adminSub, auth.sub, session.mode, auth.role]
  );
  return result.rows.length === 1;
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  let auth: AuthTokenPayload | null = null;
  if (token) {
    try {
      auth = verifyAuthToken(token);
    } catch {
      auth = null;
    }
  }

  if (auth?.accountSwitch && !isStaticRequest(pathname)) {
    let active = false;
    try {
      active = await isActiveAccountSwitch(auth);
    } catch {
      return NextResponse.json(
        { error: 'Account switch could not be verified. Please try again.' },
        { status: 503 }
      );
    }

    if (!active) {
      const response = pathname.startsWith('/api/')
        ? NextResponse.json({ error: 'Account switch session expired. Sign in again.' }, { status: 401 })
        : NextResponse.redirect(new URL('/login?reason=account_switch_expired', request.url));
      clearAuthCookie(response);
      return response;
    }

    if (isUnsafeHttpMethod(request.method) && !isAccountSwitchControlPath(pathname)) {
      const policyDecision = getAccountSwitchDecision(request.method, pathname, auth.accountSwitch.mode);
      const auditDecision = policyDecision === 'preview_read_only'
        ? 'blocked_read_only'
        : policyDecision === 'sensitive_action'
          ? 'blocked_sensitive'
          : 'allowed';
      try {
        await recordAccountSwitchRequest(auth, request, auditDecision);
      } catch {
        if (policyDecision === 'allow') {
          return NextResponse.json(
            { error: 'This action was not completed because its audit record could not be written.' },
            { status: 503 }
          );
        }
      }

      if (policyDecision !== 'allow') {
        const error = policyDecision === 'preview_read_only'
          ? 'Preview mode is read only. Choose action mode to make changes.'
          : 'This sensitive action is disabled while acting as another account.';
        return NextResponse.json({ error }, { status: 403 });
      }
    }
  }

  const destination = SUBDOMAIN_HOME[request.nextUrl.hostname.toLowerCase()];

  if (destination && request.nextUrl.pathname === '/') {
    return NextResponse.rewrite(new URL(destination, request.url));
  }

  return NextResponse.next();
}
