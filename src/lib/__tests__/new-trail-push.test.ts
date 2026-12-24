import { beforeEach, describe, expect, it, vi } from 'vitest';
import pool from '@/lib/db';
import { sendPushToUserIds } from '@/lib/push';
import { notifyNewPublicTrail } from '@/lib/new-trail-push';
import { getNewTrailRegion } from '@/lib/new-trail-push-preferences';

vi.mock('@/lib/db', () => ({ default: { query: vi.fn() } }));
vi.mock('@/lib/push', () => ({ sendPushToUserIds: vi.fn() }));

const trail = {
  id: 'trail-1',
  slug: 'chituwa-trail',
  name: 'Chituwa Trail',
  location: 'Nagarjun, Kathmandu, Nepal',
  status: 'approved',
  is_hidden: false,
};

beforeEach(() => vi.resetAllMocks());

describe('new trail push', () => {
  it('recognizes supported regions and leaves other locations unmatched', () => {
    expect(getNewTrailRegion(trail.location)).toBe('kathmandu-valley');
    expect(getNewTrailRegion('Begnas, Kaski, Nepal')).toBe('pokhara');
    expect(getNewTrailRegion('Hetauda, Nepal')).toBeNull();
  });

  it('does not announce pending or hidden trails', async () => {
    await notifyNewPublicTrail({ ...trail, status: 'pending' });
    await notifyNewPublicTrail({ ...trail, is_hidden: true });
    expect(pool.query).not.toHaveBeenCalled();
    expect(sendPushToUserIds).not.toHaveBeenCalled();
  });

  it('announces a public trail to matching subscribers once', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ trail_id: trail.id }] } as never)
      .mockResolvedValueOnce({ rows: [{ user_id: 'rider-1' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);
    await notifyNewPublicTrail(trail);
    await notifyNewPublicTrail(trail);
    expect(pool.query).toHaveBeenNthCalledWith(2, expect.any(String), ['kathmandu-valley']);
    expect(sendPushToUserIds).toHaveBeenCalledTimes(1);
    expect(sendPushToUserIds).toHaveBeenCalledWith(['rider-1'], expect.objectContaining({
      url: '/trails/chituwa-trail',
    }));
  });
});
