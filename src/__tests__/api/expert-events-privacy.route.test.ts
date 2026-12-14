import { NextRequest } from 'next/server';
import { GET } from '@/app/api/experts/[id]/events/route';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

vi.mock('@/lib/db', () => ({ default: { query: vi.fn() } }));
vi.mock('@/lib/auth', () => ({ getAuthFromRequest: vi.fn() }));

describe('GET /api/experts/[id]/events participant privacy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuthFromRequest).mockReturnValue(null);
    vi.mocked(pool.query).mockResolvedValue({ rows: [] } as never);
  });

  it('does not request attendee contact details for a public guide page', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/experts/guide-1/events'),
      { params: Promise.resolve({ id: 'guide-1' }) }
    );

    expect(response.status).toBe(200);
    const [sql, parameters] = vi.mocked(pool.query).mock.calls[0];
    expect(String(sql)).toContain("CASE WHEN $2::boolean THEN COALESCE");
    expect(parameters).toEqual(['guide-1', false]);
  });

  it('allows the hosting guide to access their participant roster', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue({
      sub: 'guide-1',
      role: 'expert',
      email: 'guide@example.com',
      iat: 1,
      exp: 999999,
    });
    vi.mocked(pool.query).mockResolvedValueOnce({
      rows: [{ role: 'expert', is_verified_expert: true, is_hidden: false }],
    } as never);

    await GET(
      new NextRequest('http://localhost/api/experts/guide-1/events'),
      { params: Promise.resolve({ id: 'guide-1' }) }
    );

    expect(vi.mocked(pool.query).mock.calls[1][1]).toEqual(['guide-1', true]);
  });
});
