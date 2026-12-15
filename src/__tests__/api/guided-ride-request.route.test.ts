import { NextRequest } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { sendEmailSafe } from '@/lib/email';
import { sendPushToUserIds } from '@/lib/push';
import { POST } from '@/app/api/trails/[id]/guided-rides/route';

vi.mock('@/lib/db', () => ({ default: { query: vi.fn() } }));
vi.mock('@/lib/auth', () => ({ getAuthFromRequest: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendEmailSafe: vi.fn() }));
vi.mock('@/lib/push', () => ({ sendPushToUserIds: vi.fn() }));

function makeRequest(body: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/trails/naudhara/guided-rides', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const guideId = '11111111-1111-4111-8111-111111111111';

describe('POST /api/trails/[id]/guided-rides', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimit).mockResolvedValue(null);
    vi.mocked(sendEmailSafe).mockResolvedValue({ sent: true } as never);
    vi.mocked(sendPushToUserIds).mockResolvedValue({ sent: 1, failed: 0 } as never);
  });

  it('requires a rider account', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue(null);
    const response = await POST(makeRequest({}), { params: Promise.resolve({ id: 'naudhara' }) });
    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('requires the selected verified guide to be associated with the trail', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue({ sub: 'rider-1', role: 'participant' } as never);
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ id: 'trail-1', name: 'Naudhara', slug: 'naudhara' }] } as never)
      .mockResolvedValueOnce({ rows: [{ id: guideId, name: 'Guide', email: 'guide@example.com' }] } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'rider-1', name: 'Rider', email: 'rider@example.com' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const response = await POST(makeRequest({
      expert_user_id: guideId, preferred_date: '2099-06-21', group_size: 1, accepted_terms: true,
    }), { params: Promise.resolve({ id: 'naudhara' }) });

    expect(response.status).toBe(400);
    expect(pool.query).toHaveBeenCalledTimes(4);
  });

  it('creates a request for an associated verified guide and notifies them', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue({ sub: 'rider-1', role: 'participant' } as never);
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ id: 'trail-1', name: 'Naudhara', slug: 'naudhara' }] } as never)
      .mockResolvedValueOnce({ rows: [{ id: guideId, name: 'Guide', email: 'guide@example.com' }] } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'rider-1', name: 'Rider', email: 'rider@example.com', phone: null }] } as never)
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ id: 'request-1' }] } as never);

    const response = await POST(makeRequest({
      expert_user_id: guideId, preferred_date: '2099-06-21', preferred_time: '08:30',
      group_size: 2, accepted_terms: true,
    }), { params: Promise.resolve({ id: 'naudhara' }) });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.request.id).toBe('request-1');
    expect(sendEmailSafe).toHaveBeenCalledTimes(1);
    expect(sendPushToUserIds).toHaveBeenCalledWith([guideId], expect.any(Object));
    expect(pool.query).toHaveBeenCalledTimes(6);
  });

  it('requires the rider to accept the terms before submitting', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue({ sub: 'rider-1', role: 'participant' } as never);
    const response = await POST(makeRequest({ accepted_terms: false }), { params: Promise.resolve({ id: 'naudhara' }) });
    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });
});
