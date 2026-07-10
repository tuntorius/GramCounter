// =====================================================================
// sw.js — Service worker for GramCounter PWA.
// Caches the app shell (HTML, CSS, JS) for offline use. Uses a
// cache-first strategy for same-origin assets, network-first for
// everything else (Supabase API calls always go to the network).
// =====================================================================

const CACHE = 'gramcounter-v1';
const APP_SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/config.js',
  './js/db.js',
  './js/auth.js',
  './js/ui.js',
  './js/i18n.js',
  './js/dragdrop.js',
  './js/inventory.js',
  './js/trips.js',
  './js/stats.js',
  './js/share.js',
  './manifest.json',
  './logo.svg',
  // External CDNs — cached for offline but updated when possible
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Don't intercept Supabase API calls — always go to network.
  if (url.hostname.includes('supabase')) return;
  // Don't intercept non-GET requests.
  if (e.request.method !== 'GET') return;

  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((resp) => {
        // Cache successful same-origin responses for next time.
        if (resp.ok && url.origin === location.origin) {
          const clone = resp.clone();
          caches.open(CACHE).then((cache) => cache.put(e.request, clone));
        }
        return resp;
      }).catch(() => cached);
    })
  );
});
