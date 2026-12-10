import { NextRequest } from 'next/server';
import { GET } from '@/app/api/services/route';
import pool from '@/lib/db';

vi.mock('@/lib/db', () => ({
  default: { query: vi.fn() },
}));

describe('GET /api/services organization type filter', () => {
  beforeEach(() => vi.clearAllMocks());

  it('filters active public services by organization type', async () => {
    vi.mocked(pool.query).mockResolvedValue({ rows: [{ id: 'service-1', price_npr: null, organization_type: 'bike_shop' }] } as never);

    const response = await GET(new NextRequest('http://localhost/api/services?organization_type=bike_shop'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.services).toEqual([{ id: 'service-1', price_npr: null, organization_type: 'bike_shop' }]);
    expect(String(vi.mocked(pool.query).mock.calls[0][0])).toContain('o.organization_type = $1');
    expect(vi.mocked(pool.query).mock.calls[0][1]).toEqual(['bike_shop']);
  });

  it('rejects unsupported organization types', async () => {
    const response = await GET(new NextRequest('http://localhost/api/services?organization_type=unsupported'));

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });
});
