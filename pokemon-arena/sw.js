/**
 * Offline shell. Everything the game needs is static, so the strategy is
 * simple: cache on install, serve cache-first, and drop old versions on
 * activate. Bumping CACHE invalidates the lot.
 */
const CACHE = 'kanto-arena-v1';
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './src/ui/style.css', './src/ui/app.js',
  './assets/icon-192.png', './assets/icon-512.png', './assets/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      // ES modules are pulled in lazily, so cache whatever the app actually asks for.
      const copy = res.clone();
      if (res.ok) caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }).catch(() => caches.match('./index.html'))),
  );
});
