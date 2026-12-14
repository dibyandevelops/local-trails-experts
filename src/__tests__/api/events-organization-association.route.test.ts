import { NextRequest } from 'next/server';
import { POST } from '@/app/api/events/route';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';

vi.mock('@/lib/db', () => ({ default: { query: vi.fn() } }));
vi.mock('@/lib/auth', () => ({ getAuthFromRequest: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn() }));

describe('POST /api/events organization association', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimit).mockResolvedValue(null);
    vi.mocked(getAuthFromRequest).mockReturnValue({
      sub: 'guide-1',
      role: 'expert',
      email: 'guide@example.com',
      iat: 1,
      exp: 999999,
    });
  });

  it('only associates an event when its verified guide is an active organization member', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ is_verified_expert: true }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const request = new NextRequest('http://localhost/api/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Community ride',
        event_date: '2027-01-01T06:30:00+05:45',
        required_expertise: 'beginner',
        organization_id: '11111111-1111-4111-8111-111111111111',
      }),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error).toMatch(/active organization member/i);
    expect(vi.mocked(pool.query)).toHaveBeenCalledTimes(2);
    expect(String(vi.mocked(pool.query).mock.calls[1][0])).toContain('om.status = \'active\'');
  });

  it('rejects an event scheduled in the past', async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ is_verified_expert: true }] } as never);

    const request = new NextRequest('http://localhost/api/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Old ride',
        event_date: '2020-01-01T06:30:00+05:45',
        required_expertise: 'beginner',
      }),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/future event date/i);
    expect(vi.mocked(pool.query)).toHaveBeenCalledTimes(1);
  });
});
