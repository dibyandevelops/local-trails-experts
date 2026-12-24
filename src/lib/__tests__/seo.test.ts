import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPublicAppUrl } from '@/lib/seo';
import { getTrailSearchTitle } from '@/lib/trail-share';

afterEach(() => vi.unstubAllEnvs());

describe('public SEO URLs', () => {
  it('uses the www host for the production domain', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://locoxperts.com/');
    expect(getPublicAppUrl()).toBe('https://www.locoxperts.com');
  });

  it('preserves other configured hosts', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://preview.example.com/');
    expect(getPublicAppUrl()).toBe('https://preview.example.com');
  });

  it('shortens a Nepal address for the trail title', () => {
    expect(getTrailSearchTitle({
      name: 'Chituwa trail',
      location: 'Nagarjun, Chandragiri, Kathmandu, Bagamati Province, Nepal',
    })).toBe('Chituwa trail | Kathmandu, Nepal');
  });
});
