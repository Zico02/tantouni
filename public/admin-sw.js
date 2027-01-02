// Service worker of the installed captain's area (scope: /admin).
// It only shows a friendly page when there is no network. Nothing else is kept on the phone:
// no bookings, no customer details, and never an old version of the site.
const CACHE = 'admin-offline-v2';
const OFFLINE = '/admin-offline.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, '/admin-icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('admin-offline-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
  else if (new URL(e.request.url).pathname === '/admin-icon-192.png') e.respondWith(fetch(e.request).catch(() => caches.match('/admin-icon-192.png')));
});
