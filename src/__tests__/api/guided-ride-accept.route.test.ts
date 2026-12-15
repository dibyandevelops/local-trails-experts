import { NextRequest } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth';
import { POST } from '@/app/api/participants/me/guided-rides/[requestId]/accept/route';

vi.mock('@/lib/db', () => ({ default: { connect: vi.fn(), query: vi.fn() } }));
vi.mock('@/lib/auth', () => ({ getAuthFromRequest: vi.fn() }));
vi.mock('@/lib/feature-flags', () => ({ ESEWA_ENABLED: true }));
vi.mock('@/lib/esewa', () => ({ getEsewaConfig: vi.fn(() => ({ isConfigured: true })) }));

describe('POST /api/participants/me/guided-rides/[requestId]/accept', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a private event booking and snapshots the pilot fee', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue({ sub: 'rider-1', role: 'participant' } as never);
    const results = [
      { rows: [] },
      { rows: [{
        id: 'guided-request-1', status: 'quoted', quoted_price_npr: 5000,
        group_size: 2, preferred_date: '2099-06-21', preferred_time: '08:00',
        trail_id: 'trail-1', trail_name: 'Naudhara', trail_location: 'Kathmandu',
        difficulty: 'medium', sport_type: 'mtb', expert_user_id: 'guide-1',
        expert_name: 'Guide', expert_email: 'guide@example.com', expert_is_verified: true,
        expert_is_hidden: false, expert_role: 'expert', participant_name: 'Rider',
        participant_email: 'rider@example.com', participant_role: 'participant',
      }] },
      { rows: [] },
      { rows: [{ id: 'association-1' }] },
      { rows: [] },
      { rows: [{ id: 'event-1' }] },
      { rows: [{ id: 'booking-1' }] },
      { rows: [{ id: 'payment-1' }] },
      { rows: [] },
      { rows: [] },
    ];
    const client = {
      query: vi.fn().mockImplementation(async () => results.shift() || { rows: [] }),
      release: vi.fn(),
    };
    vi.mocked(pool.connect).mockResolvedValue(client as never);

    const response = await POST(new NextRequest('http://localhost/api/participants/me/guided-rides/guided-request-1/accept', { method: 'POST' }), {
      params: Promise.resolve({ requestId: 'guided-request-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.event_id).toBe('event-1');
    expect(body.pricing).toMatchObject({
      totalNpr: 10000,
      platformFeeNpr: 1200,
      guidePayoutNpr: 8800,
      commissionPercent: 0.12,
    });
    const bookingInsert = vi.mocked(client.query).mock.calls.find(([sql]) => String(sql).includes('INSERT INTO bookings'));
    expect(bookingInsert?.[1]).toEqual(['event-1', 'rider-1', 2, 10000, 'guided-request-1', 0.12]);
    expect(vi.mocked(client.query).mock.calls.some(([sql]) => String(sql).includes('TRUE, \'published\''))).toBe(true);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('does not create a booking without an accepted quote', async () => {
    vi.mocked(getAuthFromRequest).mockReturnValue({ sub: 'rider-1', role: 'participant' } as never);
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'request-1', status: 'pending' }] })
        .mockResolvedValueOnce({ rows: [] }),
      release: vi.fn(),
    };
    vi.mocked(pool.connect).mockResolvedValue(client as never);

    const response = await POST(new NextRequest('http://localhost/api/accept', { method: 'POST' }), {
      params: Promise.resolve({ requestId: 'request-1' }),
    });

    expect(response.status).toBe(409);
    expect(client.query.mock.calls.some(([sql]) => String(sql).includes('INSERT INTO events'))).toBe(false);
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});
