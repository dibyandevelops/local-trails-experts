import { ImageResponse } from 'next/og';
import { getExpertSeo } from '@/lib/data/public-experts';
import { SITE_NAME } from '@/lib/seo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const alt = 'Local guide profile on LocoXperts';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

function shorten(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength - 1).trimEnd()}…` : normalized;
}

export default async function ExpertOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const expert = await getExpertSeo(id).catch(() => null);
  const name = shorten(expert?.name?.trim() || 'Local trail guide', 42);
  const city = expert?.city?.trim() || 'Nepal';
  const bio = shorten(
    expert?.bio || 'Explore trails with a local guide who knows the area.',
    150
  );
  const photoUrl = expert?.profile_photo_url || null;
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
          padding: 52,
          color: '#ecfdf5',
          background: 'linear-gradient(135deg, #052e25 0%, #064e3b 55%, #020617 100%)',
          fontFamily: 'Arial, Helvetica, sans-serif',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: -130,
            bottom: -270,
            width: 640,
            height: 640,
            borderRadius: 320,
            background: 'rgba(52, 211, 153, 0.13)',
          }}
        />
        <div
          style={{
            position: 'relative',
            display: 'flex',
            width: '100%',
            height: '100%',
            alignItems: 'center',
            gap: 46,
            border: '1px solid rgba(167, 243, 208, 0.35)',
            borderRadius: 32,
            padding: 42,
            background: 'rgba(2, 18, 22, 0.42)',
          }}
        >
          <div style={{ display: 'flex', flex: 1, height: '100%', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div
                style={{
                  display: 'flex',
                  width: 54,
                  height: 54,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 16,
                  background: '#a3e635',
                  color: '#052e25',
                  fontSize: 22,
                  fontWeight: 900,
                }}
              >
                {initials || 'LX'}
              </div>
              <div style={{ display: 'flex', fontSize: 22, fontWeight: 800, letterSpacing: 1.5 }}>{SITE_NAME}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div
                style={{
                  display: 'flex',
                  alignSelf: 'flex-start',
                  border: '1px solid rgba(167, 243, 208, 0.4)',
                  borderRadius: 999,
                  padding: '10px 16px',
                  color: '#a7f3d0',
                  fontSize: 17,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: 1,
                }}
              >
                {expert?.is_verified_expert ? 'Verified local guide' : 'Local trail guide'}
              </div>
              <div style={{ display: 'flex', fontSize: name.length > 28 ? 54 : 66, fontWeight: 900, lineHeight: 1.05 }}>
                {name}
              </div>
              <div style={{ display: 'flex', color: '#a7f3d0', fontSize: 24 }}>{city}</div>
              <div style={{ display: 'flex', color: 'rgba(236, 253, 245, 0.86)', fontSize: 23, lineHeight: 1.4 }}>
                {bio}
              </div>
            </div>
            <div style={{ display: 'flex', color: 'rgba(236, 253, 245, 0.65)', fontSize: 18 }}>
              Local trail knowledge · Guided rides
            </div>
          </div>
          <div
            style={{
              position: 'relative',
              display: 'flex',
              width: 360,
              height: 440,
              flexShrink: 0,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              border: '1px solid rgba(167, 243, 208, 0.45)',
              borderRadius: 30,
              background: 'linear-gradient(145deg, #047857, #022c22)',
            }}
          >
            {photoUrl ? (
              <img
                src={photoUrl}
                alt=""
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <div style={{ display: 'flex', color: '#d9f99d', fontSize: 112, fontWeight: 900 }}>{initials || 'LX'}</div>
            )}
            {photoUrl && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  background: 'linear-gradient(180deg, transparent 48%, rgba(2,6,23,0.5))',
                }}
              />
            )}
          </div>
        </div>
      </div>
    ),
    size
  );
}
