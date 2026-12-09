export type OfflineTrailReference = {
  id: string;
  slug?: string | null;
};

const TRAIL_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TRAIL_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

export function cacheTrailsForOffline(trails: OfflineTrailReference[]) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  const safeTrails = trails
    .filter((trail) => TRAIL_ID_PATTERN.test(trail.id))
    .map(({ id, slug }) => ({
      id,
      slug: slug && TRAIL_SLUG_PATTERN.test(slug) ? slug : null,
    }))
    .slice(0, 50);
  if (safeTrails.length === 0) return;

  void navigator.serviceWorker.ready
    .then((registration) => {
      (registration.active || navigator.serviceWorker.controller)?.postMessage({
        type: 'CACHE_SAVED_TRAILS',
        trails: safeTrails,
      });
    })
    .catch(() => {});
}
