/* GreenLinks service worker: makes the game load instantly and work offline. */
const VERSION = 'gl-v2';
const SHELL = ['/', '/site.webmanifest', '/favicon.svg', '/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const networkFirst = async (request) => {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    return (await cache.match(request)) || (request.mode === 'navigate' ? cache.match('/') : Response.error());
  }
};

const cacheFirst = async (request) => {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  // Never cache an HTML fallback in place of a real file.
  if (res.ok && !(res.headers.get('content-type') || '').includes('text/html')) cache.put(request, res.clone());
  return res;
};

const staleWhileRevalidate = async (request) => {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  const fresh = fetch(request)
    .then((res) => {
      if (res.ok && !(res.headers.get('content-type') || '').includes('text/html')) cache.put(request, res.clone());
      return res;
    })
    .catch(() => hit || Response.error());
  return hit || fresh;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Content-hashed files never change: serve from cache.
  if (url.pathname.startsWith('/assets/') || /^\/data\/players\..+\.json$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.pathname.startsWith('/partners/')) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }
  // Pages, manifest and puzzles: always try the network first so new deploys show up immediately.
  if (request.mode === 'navigate' || url.pathname.startsWith('/data/')) {
    event.respondWith(networkFirst(request));
  }
});
