// Service worker of the installed public site (the captain's area has its own: admin-sw.js).
// It only shows a friendly page when there is no network. Nothing else is kept on the phone,
// so visitors never see an old version of the site.
const CACHE = 'site-offline-v1';
const OFFLINE = '/site-offline.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, '/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('site-offline-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
  else if (new URL(e.request.url).pathname === '/icon-192.png') e.respondWith(fetch(e.request).catch(() => caches.match('/icon-192.png')));
});
