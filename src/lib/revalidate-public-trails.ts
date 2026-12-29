import { revalidateTag } from 'next/cache';

export function revalidateHomeFeaturedTrails() {
  try {
    revalidateTag('home-featured-trails', { expire: 0 });
  } catch {
    console.warn('Unable to revalidate home featured trails.');
  }
}
