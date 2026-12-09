const CACHE_NAME = 'mtb-trail-finder-v5';
const TRAIL_CACHE_NAME = 'mtb-trails-v1';
const TRAIL_IMAGE_CACHE_NAME = 'mtb-trail-images-v1';
const STATIC_CACHE_NAME = 'mtb-static-v1';
const MAX_TRAIL_CACHE_ENTRIES = 200;
const MAX_TRAIL_IMAGE_CACHE_ENTRIES = 200;
const MAX_STATIC_CACHE_ENTRIES = 300;
const OFFLINE_URL = '/offline';

function isPublicTrailPage(url) {
  const segments = url.pathname.split('/').filter(Boolean);
  return segments.length === 2 && segments[0] === 'trails' && segments[1] !== 'create';
}

function isTrailMapRequest(url) {
  return /^\/api\/trails\/[0-9a-f-]+\/map$/i.test(url.pathname);
}

function trailPageRequest(url) {
  return new Request(`${url.origin}${url.pathname}`, { method: 'GET' });
}

async function cacheResponse(cacheName, request, response, maxEntries = MAX_TRAIL_CACHE_ENTRIES) {
  if (!response || response.status !== 200 || response.type !== 'basic') return;

  const cache = await caches.open(cacheName);
  await cache.delete(request);
  await cache.put(request, response.clone());
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
  }
}

async function cacheSavedTrail(reference) {
  if (!reference || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reference.id)) {
    return;
  }

  const slug = typeof reference.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(reference.slug)
    ? reference.slug
    : reference.id;
  const urls = [
    new URL(`/trails/${encodeURIComponent(slug)}`, self.location.origin),
    new URL(`/api/trails/${encodeURIComponent(reference.id)}/map`, self.location.origin),
  ];

  await Promise.all(urls.map(async (url) => {
    const request = new Request(url.href, { method: 'GET', credentials: 'same-origin' });
    try {
      const response = await fetch(request);
      await cacheResponse(TRAIL_CACHE_NAME, request, response);
    } catch {
      // Offline packs are best-effort and are refreshed when a connection returns.
    }
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(['/', OFFLINE_URL, '/manifest.webmanifest', '/icons/icon-192x192.png'])
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => ![CACHE_NAME, TRAIL_CACHE_NAME, TRAIL_IMAGE_CACHE_NAME, STATIC_CACHE_NAME].includes(key)).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_SAVED_TRAILS' || !Array.isArray(event.data.trails)) return;

  const references = event.data.trails.slice(0, 50);
  event.waitUntil(Promise.all(references.map(cacheSavedTrail)));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.open(STATIC_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.status === 200 && response.type === 'basic') {
          await cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  if (url.pathname === '/_next/image') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          await cacheResponse(TRAIL_IMAGE_CACHE_NAME, request, response, MAX_TRAIL_IMAGE_CACHE_ENTRIES);
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(TRAIL_IMAGE_CACHE_NAME);
          return (await cache.match(request)) || Response.error();
        })
    );
    return;
  }

  if (isTrailMapRequest(url)) {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          await cacheResponse(TRAIL_CACHE_NAME, request, response);
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(TRAIL_CACHE_NAME);
          return (await cache.match(request)) || Response.error();
        })
    );
    return;
  }

  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (isPublicTrailPage(url)) {
            await cacheResponse(TRAIL_CACHE_NAME, trailPageRequest(url), response);
          }
          return response;
        })
        .catch(async () => {
          if (isPublicTrailPage(url)) {
            const trailCache = await caches.open(TRAIL_CACHE_NAME);
            const cachedTrail = await trailCache.match(trailPageRequest(url));
            if (cachedTrail) return cachedTrail;
          }
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(OFFLINE_URL)) || Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (!response || response.status !== 200 || response.type !== 'basic') {
            return response;
          }
          const cloned = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
          return response;
        })
        .catch(() => cached);
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'LocoXperts', body: event.data.text() } };
  }

  const title =
    payload?.notification?.title || payload?.data?.title || 'LocoXperts';
  const body =
    payload?.notification?.body ||
    payload?.data?.body ||
    'You have a new notification.';
  const icon = payload?.notification?.icon || '/icons/icon-192x192.png';
  const url = payload?.data?.url || payload?.fcmOptions?.link || '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge: '/icons/icon-64x64.png',
      tag: payload?.data?.tag || 'locoxperts-notification',
      renotify: false,
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification?.data?.url || '/', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
