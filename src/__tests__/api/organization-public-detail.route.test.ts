import { NextRequest } from 'next/server';
import { GET } from '@/app/api/organizations/[id]/route';
import pool from '@/lib/db';

vi.mock('@/lib/db', () => ({
  default: { query: vi.fn() },
}));

const context = { params: Promise.resolve({ id: 'community-org' }) };

describe('GET /api/organizations/[id]?detail=true', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns all eligible public campaigns, updates, and promotions', async () => {
    const organization = {
      id: 'org-1',
      is_active: true,
      is_verified: true,
      subscription_status: 'active',
      subscription_expires_at: null,
    };
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [organization] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'campaign-1' }, { id: 'campaign-2' }, { id: 'campaign-3' }, { id: 'campaign-4' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: Array.from({ length: 9 }, (_, index) => ({ id: `update-${index}` })) } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'promotion-1' }, { id: 'promotion-2' }] } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'event-1', title: 'Group ride' }] } as never);

    const request = new NextRequest('http://localhost/api/organizations/community-org?detail=true');
    const response = await GET(request, context);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.campaigns).toHaveLength(4);
    expect(body.updates).toHaveLength(9);
    expect(body.promotions).toHaveLength(2);
    expect(body.events).toEqual([{ id: 'event-1', title: 'Group ride' }]);
    const publicQueries = vi.mocked(pool.query).mock.calls.slice(3);
    expect(publicQueries[0][0]).not.toMatch(/LIMIT\s+3/i);
    expect(publicQueries[2][0]).not.toMatch(/LIMIT\s+8/i);
    expect(publicQueries[4][0]).not.toMatch(/LIMIT\s+1/i);
    const eventsQuery = String(publicQueries.find(([sql]) => String(sql).includes('FROM events e'))?.[0]);
    expect(eventsQuery).toContain("om.status = 'active'");
    expect(eventsQuery).toContain('host.is_verified_expert = TRUE');
    expect(eventsQuery).toContain("e.status = 'published'");
    expect(eventsQuery).toContain('LOWER(ep.participant_email)');
    expect(eventsQuery).not.toMatch(/LIMIT\s+6/i);
  });
});
