import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { clearAuthCookie, getAuthFromRequest } from '@/lib/auth';

export async function POST(request: NextRequest) {
  const auth = getAuthFromRequest(request);
  if (auth?.accountSwitch) {
    try {
      await pool.query(
        `
          UPDATE admin_account_switch_sessions
          SET ended_at = NOW()
          WHERE id = $1 AND ended_at IS NULL
        `,
        [auth.accountSwitch.sessionId]
      );
    } catch (error) {
      console.error('Unable to close account switch during logout:', error);
    }
  }
  const response = NextResponse.json({ success: true }, { status: 200 });
  clearAuthCookie(response);
  return response;
}
