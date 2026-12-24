const DEFAULT_PROD_URL = 'https://www.locoxperts.com';

export const SITE_NAME = 'LocoXperts';
export const DEFAULT_TITLE = `${SITE_NAME} — Kathmandu MTB Trails, Local Experts & Ride Support`;
export const DEFAULT_DESCRIPTION =
  'Find Kathmandu and Nepal mountain bike trails, route guides, local experts, ride support, organizations, campaigns, and cycle hubs.';
export const DEFAULT_OG_IMAGE_PATH = '/opengraph-image';

function normalizePublicAppUrl(value: string) {
  return value
    .replace(/^https?:\/\/(?:www\.)?locoxperts\.com(?=\/|$)/i, 'https://www.locoxperts.com')
    .replace(/\/+$/, '');
}

export function getPublicAppUrl() {
  const explicit = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || '').trim();
  if (explicit) return normalizePublicAppUrl(explicit);

  const vercel = (process.env.VERCEL_URL || '').trim();
  if (vercel) return normalizePublicAppUrl(`https://${vercel}`);

  return DEFAULT_PROD_URL;
}

export function absoluteUrl(pathname: string) {
  const base = getPublicAppUrl();
  if (!pathname) return base;
  if (pathname.startsWith('http://') || pathname.startsWith('https://')) return pathname;
  const slashPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${base}${slashPath}`;
}
