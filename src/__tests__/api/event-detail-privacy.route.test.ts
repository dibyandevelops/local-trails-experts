import { NextRequest } from 'next/server';
import { GET } from '@/app/api/events/[id]/route';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';

vi.mock('@/lib/db', () => ({ default: { query: vi.fn() } }));
vi.mock('@/lib/auth', () => ({ getAuthFromRequest: vi.fn() }));

describe('GET /api/events/[id] private event access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAuthFromRequest).mockReturnValue(null);
    vi.mocked(pool.query).mockResolvedValue({
      rows: [{ id: 'event-1', is_private: true, host_user_id: 'guide-1' }],
    } as never);
  });

  it('does not disclose private event data to anonymous visitors', async () => {
    const response = await GET(
      new NextRequest('http://localhost/api/events/event-1'),
      { params: Promise.resolve({ id: 'event-1' }) }
    );
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe('Event not found');
    expect(pool.query).toHaveBeenCalledTimes(1);
  });
});
