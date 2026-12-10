import { NextRequest } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest, setAuthCookie, signAuthToken } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { POST as startSwitch } from '@/app/api/admin/account-switch/start/route';
import { POST as stopSwitch } from '@/app/api/admin/account-switch/stop/route';

vi.mock('@/lib/db', () => ({
  default: { query: vi.fn(), connect: vi.fn() },
}));

vi.mock('@/lib/auth', () => ({
  ACCOUNT_SWITCH_TTL_SECONDS: 900,
  getAuthFromRequest: vi.fn(),
  setAuthCookie: vi.fn(),
  signAuthToken: vi.fn(() => 'signed-token'),
}));

vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn() }));

const adminAuth = {
  sub: 'admin-1',
  role: 'admin' as const,
  email: 'admin@example.com',
  iat: 1,
  exp: 9999999999,
};

function request(path: string, body: Record<string, unknown> = {}) {
  return new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    headers: { origin: 'http://localhost', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('admin account switch routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimit).mockResolvedValue(null as never);
  });

  it('revalidates admin access in the database before starting a switch', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue(adminAuth);
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'admin-1', role: 'participant' }] })
      .mockResolvedValueOnce({ rows: [] });
    const release = vi.fn();
    vi.mocked(pool.connect).mockResolvedValue({ query, release } as never);

    const response = await startSwitch(request('/api/admin/account-switch/start', {
      targetUserId: 'rider-1',
      mode: 'preview',
      reason: 'Reproduce a reported profile issue',
    }));

    expect(response.status).toBe(403);
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
    expect(query).not.toHaveBeenCalledWith(expect.stringContaining('INSERT INTO admin_account_switch_sessions'), expect.anything());
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('creates a short-lived preview session for an eligible rider', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue(adminAuth);
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'admin-1', email: 'admin@example.com', role: 'admin' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'rider-1', name: 'Rider One', email: 'rider@example.com', role: 'participant' }] })
      .mockResolvedValueOnce({ rows: [] });
    vi.mocked(pool.connect).mockResolvedValue({ query, release: vi.fn() } as never);

    const response = await startSwitch(request('/api/admin/account-switch/start', {
      targetUserId: 'rider-1',
      mode: 'preview',
      reason: 'Reproduce a reported profile issue',
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.target.role).toBe('participant');
    expect(signAuthToken).toHaveBeenCalledWith(expect.objectContaining({
      sub: 'rider-1',
      role: 'participant',
      accountSwitch: expect.objectContaining({ adminSub: 'admin-1', mode: 'preview' }),
    }), 900);
    expect(setAuthCookie).toHaveBeenCalledWith(response, 'signed-token', 900);
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('restores the active admin account and closes the audit session', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue({
      sub: 'rider-1',
      role: 'participant',
      email: 'rider@example.com',
      iat: 1,
      exp: 9999999999,
      accountSwitch: {
        sessionId: 'session-1',
        adminSub: 'admin-1',
        mode: 'action',
        targetName: 'Rider One',
      },
    });
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ id: 'admin-1', email: 'admin@example.com', role: 'admin' }] } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'session-1' }] } as never);

    const response = await stopSwitch(request('/api/admin/account-switch/stop'));

    expect(response.status).toBe(200);
    expect(pool.query).toHaveBeenLastCalledWith(expect.stringContaining('UPDATE admin_account_switch_sessions'), [
      'session-1', 'admin-1', 'rider-1',
    ]);
    expect(signAuthToken).toHaveBeenCalledWith({
      sub: 'admin-1', role: 'admin', email: 'admin@example.com',
    });
  });
});
