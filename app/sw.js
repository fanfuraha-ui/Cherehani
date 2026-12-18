// Service worker: cache the app shell on install so it opens with no network.
// Bump VERSION on every release; old caches are deleted on activate.
const VERSION = 'jkmd-v3';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './img/machine.jpg', './img/machine-sm.jpg', './icons/icon-192.png', './icons/favicon-32.png', './icons/apple-touch-icon.png',
  './js/app.js', './js/config.js', './js/seed.js', './js/matcher.js', './js/i18n.js',
  './js/store.js', './js/speech.js', './js/sync.js', './js/history.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // API calls go straight to the network; the app handles offline itself.
  if (url.origin !== location.origin) return;
  // Cache first for the shell, then refresh in the background (stale-while-revalidate).
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || cache.match('./index.html');
    }),
  );
});
