import { Suspense } from 'react';
import { permanentRedirect } from 'next/navigation';
import TrailPageClient from './trail-page-client';
import TrailRideNotes from './trail-ride-notes';
import { isUuidLike } from '@/lib/trail-slug';
import {
  fetchPublicTrailByIdentifier,
  getPublicTrailRedirectSlug,
} from '@/lib/data/public-trails';

// The root layout reads the session cookie, so this route must render per request.
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

type Params = {
  id: string;
};

export default async function TrailPage({ params }: { params: Promise<Params> }) {
  const { id: identifier } = await params;
  const initialTrail = await fetchPublicTrailByIdentifier(identifier);

  if (initialTrail?.slug && isUuidLike(identifier) && initialTrail.matched_by === 'id') {
    permanentRedirect(`/trails/${initialTrail.slug}`);
  }

  if (!initialTrail) {
    const currentSlug = await getPublicTrailRedirectSlug(identifier);
    if (currentSlug) permanentRedirect(`/trails/${encodeURIComponent(currentSlug)}`);
  }

  return (
    <TrailPageClient
      trailId={initialTrail?.id || identifier}
      initialTrail={initialTrail}
      rideNotesSlot={
        initialTrail?.id ? (
          <Suspense fallback={null}>
            <TrailRideNotes trailId={initialTrail.id} />
          </Suspense>
        ) : null
      }
    />
  );
}
