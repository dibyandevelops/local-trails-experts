import { NextRequest } from 'next/server';
import { POST } from '@/app/api/platform-survey/route';
import pool from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';

vi.mock('@/lib/db', () => ({ default: { query: vi.fn() } }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: vi.fn() }));

describe('POST /api/platform-survey', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimit).mockResolvedValue(null);
  });

  it('stores anonymous survey answers without requiring an account', async () => {
    const request = new NextRequest('http://localhost/api/platform-survey', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        audience_roles: ['rider'],
        satisfaction_rating: 4,
        desired_features: ['group_rides'],
        ride_intent: 'yes',
        ride_types: ['easy_social_ride'],
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(201);
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO platform_survey_responses'), [
      ['rider'], 4, ['group_rides'], 'yes', ['easy_social_ride'], null, null, null,
    ]);
  });

  it('requires conditional intent answers for selected roles', async () => {
    const request = new NextRequest('http://localhost/api/platform-survey', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audience_roles: ['guide'], satisfaction_rating: 3 }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('keeps exploring exclusive from audience roles', async () => {
    const request = new NextRequest('http://localhost/api/platform-survey', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audience_roles: ['exploring', 'rider'], satisfaction_rating: 3, ride_intent: 'maybe' }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });
});
