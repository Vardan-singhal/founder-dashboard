const VERSION = 'founderos-v9';
const APP_ICON = '/icons/icon-192.png?v=arka';
const SHELL = [
  '/offline.html', '/manifest.json', '/icons/arka-logo.png', APP_ICON,
  '/icons/icon-512.png?v=arka', '/icons/icon-maskable-512.png?v=arka', '/icons/apple-touch-icon.png?v=arka',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('founderos-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }
  if (/\/_next\/static\/|\/icons\/|\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(async (res) => {
      if (res.ok) await (await caches.open(VERSION)).put(req, res.clone());
      return res;
    })));
  }
});
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

function notificationPath(value) {
  if (typeof value === 'string' && value.startsWith('/')) {
    try {
      const url = new URL(value, self.location.origin);
      if (url.origin === self.location.origin && !url.pathname.startsWith('/api/')) {
        return url.pathname + url.search + url.hash;
      }
    } catch { /* Ignore invalid notification links. */ }
  }
  return '/notifications';
}

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { /* Use the default notification. */ }
  event.waitUntil(self.registration.showNotification(data.title || 'Arka Founder Dashboard', {
    body: data.body ?? 'You have a new CRM notification.',
    icon: APP_ICON,
    badge: APP_ICON,
    tag: data.id || 'founderos-update',
    data: { url: notificationPath(data.link), mode: data.mode },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const { url: target, mode } = event.notification.data || {};
    const url = new URL(notificationPath(target), self.location.origin).href;
    if (mode === 'pwa') {
      // Let the browser launch or reuse the installed app instead of selecting a browser tab.
      try {
        await self.clients.openWindow(url);
        return;
      } catch { /* Fall back to an existing CRM window if opening fails. */ }
    }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => client.url === url) || windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      try {
        const client = existing.url === url ? existing : await existing.navigate(url);
        if (client) { await client.focus(); return; }
      } catch { /* Open a CRM window if the previous client closed or navigation failed. */ }
    }
    await self.clients.openWindow(url);
  })());
});
