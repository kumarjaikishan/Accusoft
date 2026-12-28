/* Accusoft PWA Service Worker — App-Shell Caching Only
 * SECURITY GUARANTEE: Never caches /api/* requests, auth tokens, or Vault ciphertext.
 * UPDATE GUARANTEE: Navigation (index.html) is Network-First so installed PWAs always
 * receive the latest deployed build automatically when online.
 */

const CACHE_VERSION = '__ACCUSOFT_BUILD_ID__';
const STATIC_CACHE = `accusoft-static-${CACHE_VERSION}`;
const SHELL_PRECACHE = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/logo.webp',
  '/favicon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(SHELL_PRECACHE))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('accusoft-static-') && key !== STATIC_CACHE)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle GET requests
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only cache same-origin requests
  if (url.origin !== self.location.origin) return;

  // Strictly NEVER cache API responses, auth endpoints, or vault data
  if (url.pathname.startsWith('/api/')) return;

  // Never cache the service worker script or manifest permanently
  if (url.pathname === '/sw.js') return;

  // Navigation requests (HTML): Network-First so installed PWAs always load the newest release
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cachedShell = await caches.match('/index.html');
          if (cachedShell) return cachedShell;
          return (await caches.match('/offline.html')) || Response.error();
        })
    );
    return;
  }

  // Hashed Vite build assets (/assets/*): Cache-First (filenames change on every deploy)
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        });
      })
    );
    return;
  }

  // Other static files (icons, logo, manifest): Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
