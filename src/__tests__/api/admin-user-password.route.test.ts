import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { sendEmailSafe } from '@/lib/email';
import { POST as updatePassword } from '@/app/api/admin/users/[id]/password/route';

vi.mock('@/lib/db', () => ({
  default: { query: vi.fn(), connect: vi.fn() },
}));
vi.mock('bcryptjs', () => ({ default: { hash: vi.fn() } }));
vi.mock('@/lib/auth', () => ({ getAuthFromRequest: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendEmailSafe: vi.fn() }));
vi.mock('@/lib/email-templates', () => ({
  buildPasswordResetEmail: vi.fn(() => ({ subject: 'Reset', text: 'Reset', html: '<p>Reset</p>' })),
  getAppUrl: vi.fn(() => 'https://trails.locoxperts.com'),
}));

const adminAuth = {
  sub: 'admin-1',
  role: 'admin' as const,
  email: 'admin@example.com',
  iat: 1,
  exp: 9999999999,
};

function request(body: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/admin/users/rider-1/password', {
    method: 'POST',
    headers: { origin: 'http://localhost', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeClientQuery() {
  return vi.fn()
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [{ id: 'admin-1', role: 'admin' }] })
    .mockResolvedValueOnce({ rows: [{ id: 'rider-1', name: 'Rider One', email: 'rider@example.com', role: 'participant' }] });
}

describe('POST /api/admin/users/[id]/password', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuthFromRequest).mockReturnValue(adminAuth);
    vi.mocked(rateLimit).mockResolvedValue(null as never);
    vi.mocked(bcrypt.hash).mockResolvedValue('new-hash' as never);
  });

  it('sets the password, invalidates active reset links, and records the action', async () => {
    const query = makeClientQuery()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] })
      .mockResolvedValueOnce({ rows: [] });
    vi.mocked(pool.connect).mockResolvedValue({ query, release: vi.fn() } as never);

    const response = await updatePassword(
      request({ action: 'set_password', password: 'Trailpass8' }),
      { params: Promise.resolve({ id: 'rider-1' }) }
    );

    expect(response.status).toBe(200);
    expect(bcrypt.hash).toHaveBeenCalledWith('Trailpass8', 10);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE users SET password_hash'),
      ['new-hash', 'rider-1']
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE password_reset_tokens'),
      ['rider-1']
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO admin_password_actions'),
      ['admin-1', 'rider-1', 'set_password', 'completed']
    );
  });

  it('sends a reset link to the selected account email', async () => {
    const query = makeClientQuery()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 2 }] });
    vi.mocked(pool.connect).mockResolvedValue({ query, release: vi.fn() } as never);
    vi.mocked(pool.query).mockResolvedValue({ rows: [] } as never);
    vi.mocked(sendEmailSafe).mockResolvedValue({ sent: true, provider: 'resend' } as never);

    const response = await updatePassword(
      request({ action: 'send_reset_link' }),
      { params: Promise.resolve({ id: 'rider-1' }) }
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.email).toBe('rider@example.com');
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO password_reset_tokens'),
      expect.arrayContaining(['rider-1'])
    );
    expect(sendEmailSafe).toHaveBeenCalledWith(expect.objectContaining({
      to: 'rider@example.com',
      subject: 'Reset',
      dedupeKey: expect.stringMatching(/^admin-password-reset:rider-1:/),
    }));
  });

  it('rejects a direct password that does not meet the existing password policy', async () => {
    const response = await updatePassword(
      request({ action: 'set_password', password: 'short' }),
      { params: Promise.resolve({ id: 'rider-1' }) }
    );
    expect(response.status).toBe(400);
    expect(pool.connect).not.toHaveBeenCalled();
  });
});
