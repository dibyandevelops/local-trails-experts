import { revalidateTag } from 'next/cache';

// Cache invalidation must never turn a completed event mutation into a 500.
export function revalidatePublicEventCount() {
  try {
    revalidateTag('public-event-count', 'max');
  } catch {
    console.warn('Unable to revalidate public event count.');
  }
}
