import { revalidateTag } from 'next/cache';

export function revalidatePublicTrailPages() {
  try {
    revalidateTag('public-trails', { expire: 0 });
    revalidateTag('public-trail-ride-notes', { expire: 0 });
  } catch {
    console.warn('Unable to revalidate public trail page data.');
  }
}

export function revalidatePublicTrailNotes() {
  try {
    revalidateTag('public-trail-ride-notes', { expire: 0 });
  } catch {
    console.warn('Unable to revalidate public trail ride notes.');
  }
}
