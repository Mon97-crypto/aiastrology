// Astaara service worker: makes the app installable and shows Astaara's notes.
// Network-first; no caching of API data.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

self.addEventListener('push', (event) => {
  let note = {};
  try { note = event.data ? event.data.json() : {}; } catch { note = { body: event.data?.text() }; }
  const title = note.title || 'Astaara 💫';
  event.waitUntil(self.registration.showNotification(title, {
    body: note.body || 'Your stars have something to say ✨',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    tag: note.tag || 'astaara',
    renotify: true,
    data: { url: note.url || '/#today' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/#today', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        await w.focus();
        return w.navigate(url).catch(() => w.postMessage({ type: 'open', url }));
      }
    }
    return self.clients.openWindow(url);
  })());
});
