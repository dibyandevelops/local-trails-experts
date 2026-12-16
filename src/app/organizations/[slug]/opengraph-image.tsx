import { ImageResponse } from 'next/og';
import { getOrganizationSeo } from '@/lib/data/public-organizations';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/organization-types';
import { SITE_NAME } from '@/lib/seo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const alt = 'Organization profile on LocoXperts';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

function shorten(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength - 1).trimEnd()}…` : normalized;
}

export default async function OrganizationOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const organization = await getOrganizationSeo(slug).catch(() => null);
  const name = shorten(organization?.name || 'Local cycling organization', 48);
  const type = organization?.organization_type
    ? ORGANIZATION_TYPE_LABELS[organization.organization_type]
    : 'Cycling organization';
  const location = [organization?.city, organization?.country].filter(Boolean).join(', ');
  const tagline = shorten(
    organization?.tagline || organization?.description || 'Connecting riders, trails, and local cycling communities.',
    112
  );
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          padding: 56,
          color: '#ecfdf5',
          background: 'linear-gradient(135deg, #052e25 0%, #064e3b 55%, #020617 100%)',
          fontFamily: 'Arial, Helvetica, sans-serif',
        }}
      >
        <div
          style={{
            position: 'absolute',
            right: -80,
            top: -190,
            width: 560,
            height: 560,
            borderRadius: 280,
            background: 'rgba(52, 211, 153, 0.12)',
          }}
        />
        <div
          style={{
            position: 'relative',
            display: 'flex',
            width: '100%',
            flexDirection: 'column',
            justifyContent: 'space-between',
            border: '1px solid rgba(167, 243, 208, 0.35)',
            borderRadius: 32,
            padding: 46,
            background: 'rgba(2, 18, 22, 0.42)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 58,
                height: 58,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 18,
                background: '#a3e635',
                color: '#052e25',
                fontSize: 23,
                fontWeight: 900,
              }}
            >
              {initials || 'LX'}
            </div>
            <div style={{ display: 'flex', fontSize: 22, fontWeight: 800, letterSpacing: 1.5 }}>{SITE_NAME}</div>
            <div
              style={{
                display: 'flex',
                marginLeft: 'auto',
                border: '1px solid rgba(167, 243, 208, 0.4)',
                borderRadius: 999,
                padding: '10px 16px',
                color: '#a7f3d0',
                fontSize: 17,
                fontWeight: 700,
              }}
            >
              {shorten(type, 34)}
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 980 }}>
            <div style={{ display: 'flex', fontSize: name.length > 34 ? 54 : 68, fontWeight: 900, lineHeight: 1.05 }}>
              {name}
            </div>
            {location && <div style={{ display: 'flex', color: '#a7f3d0', fontSize: 25 }}>{location}</div>}
            <div style={{ display: 'flex', color: 'rgba(236, 253, 245, 0.86)', fontSize: 25, lineHeight: 1.35 }}>
              {tagline}
            </div>
          </div>
          <div style={{ display: 'flex', color: 'rgba(236, 253, 245, 0.65)', fontSize: 18 }}>
            Trails · Events · Local cycling community
          </div>
        </div>
      </div>
    ),
    size
  );
}
