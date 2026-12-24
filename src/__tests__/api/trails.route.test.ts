import { NextRequest } from 'next/server';
import { POST } from '@/app/api/trails/route';
import pool from '@/lib/db';
import { parseGPX } from '@/lib/gpx-parser';
import { notifyAdminsOfPendingTrail, notifyNewPublicTrail } from '@/lib/new-trail-push';
import { getAuthFromRequest } from '@/lib/auth';

vi.mock('@/lib/db', () => ({
  default: {
    query: vi.fn(),
  },
}));

vi.mock('@/lib/gpx-parser', () => ({
  parseGPX: vi.fn(),
}));

vi.mock('@/lib/new-trail-push', () => ({
  notifyAdminsOfPendingTrail: vi.fn(),
  notifyNewPublicTrail: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  getAuthFromRequest: vi.fn(),
}));

function makeMultipartRequest(formData: { get: (key: string) => any }) {
  // NextRequest's multipart parsing can be flaky in unit tests; we only need
  // headers + formData() for this route handler.
  return {
    headers: new Headers({ 'content-type': 'multipart/form-data; boundary=unit-test' }),
    formData: async () => formData,
  } as unknown as NextRequest;
}

function makeFakeFormData(fields: Record<string, any>) {
  return {
    get: (key: string) => (key in fields ? fields[key] : null),
  };
}

describe('POST /api/trails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(parseGPX).mockResolvedValue({
      coordinates: [{ latitude: 27.7, longitude: 85.3, elevation: 1300 }],
      totalDistance: 12.3,
      elevationGain: 420,
      elevationLoss: 420,
      minElevation: 1200,
      maxElevation: 1600,
    } as any);
    vi.mocked(getAuthFromRequest).mockReturnValue({
      sub: 'participant-1', role: 'participant', email: 'rider@example.com', iat: 1, exp: 999999,
    } as any);
    vi.mocked(pool.query).mockResolvedValue({
      rows: [{ id: 'participant-1', name: 'Rider', email: 'rider@example.com', role: 'participant', is_verified_expert: false }],
    } as never);
  });

  it('returns 400 when request is not multipart/form-data', async () => {
    const request = new NextRequest('http://localhost/api/trails', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/multipart\/form-data/i);
    expect(vi.mocked(pool.query)).toHaveBeenCalledTimes(1); // Current account role is checked first.
  });

  it('returns 400 when GPX file is missing', async () => {
    const formData = makeFakeFormData({
      name: 'Trail One',
      difficulty: 'easy',
      location: 'Anywhere',
      sport_type: 'mtb',
    });

    const request = makeMultipartRequest(formData);
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/gpx file is required/i);
  });

  it('creates pending trail for a signed-in participant', async () => {
    const formData = makeFakeFormData({
      name: 'Trail One',
      description: 'Test',
      difficulty: 'easy',
      location: 'Anywhere',
      sport_type: 'mtb',
      safety_labels: JSON.stringify(['helmet', 'water']),
      gpx_file: {
        name: 'route.gpx',
        text: async () => '<gpx></gpx>',
      },
    });

    vi.mocked(pool.query).mockImplementation(async (sql: any) => {
      const query = String(sql);
      if (query.includes('SELECT id, name, email, role, is_verified_expert FROM users')) {
        return { rows: [{ id: 'participant-1', name: 'Rider', email: 'rider@example.com', role: 'participant', is_verified_expert: false }] } as never;
      }
      if (query.includes('SELECT id FROM trails')) return { rows: [] } as never;
      if (query.includes('INSERT INTO trails')) {
        return { rows: [{ id: 'trail-1', name: 'Trail One' }] } as never;
      }
      return { rows: [] } as never;
    });

    const request = makeMultipartRequest(formData);
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.trail.id).toBe('trail-1');
    expect(body.requiresApproval).toBe(true);
    expect(notifyAdminsOfPendingTrail).toHaveBeenCalledWith('Trail One');
    expect(notifyNewPublicTrail).not.toHaveBeenCalled();
  });

  it('announces an approved trail for admin', async () => {
    const formData = makeFakeFormData({
      name: 'Trail Two',
      difficulty: 'medium',
      location: 'Somewhere',
      sport_type: 'mtb',
      gpx_file: {
        name: 'route.gpx',
        text: async () => '<gpx></gpx>',
      },
    });

    vi.mocked(getAuthFromRequest).mockReturnValue({
      sub: 'admin-1',
      role: 'admin',
      email: 'admin@example.com',
      iat: 1,
      exp: 999999,
    } as any);

    vi.mocked(pool.query).mockImplementation(async (sql: any) => {
      const query = String(sql);
      if (query.includes('SELECT id FROM trails')) return { rows: [] } as never;
      if (query.includes('FROM users WHERE id = $1')) {
        return {
          rows: [{ id: 'admin-1', name: 'Admin', email: 'admin@example.com', role: 'admin', is_verified_expert: true }],
        } as never;
      }
      if (query.includes('INSERT INTO trails')) {
        return { rows: [{ id: 'trail-2', name: 'Trail Two' }] } as never;
      }
      return { rows: [] } as never;
    });

    const request = makeMultipartRequest(formData);
    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.trail.id).toBe('trail-2');
    expect(body.requiresApproval).toBe(false);
    expect(notifyAdminsOfPendingTrail).not.toHaveBeenCalled();
    expect(notifyNewPublicTrail).toHaveBeenCalledWith(body.trail);
  });
});
