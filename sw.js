/* GRApro offline-first PWA shell. API and personal data are never cached. */
const CACHE_PREFIX = 'grapro-shell-';
const CACHE_NAME = 'grapro-shell-6.1.0';
const CORE = [
  './', './index.html', './privacy.html', './manifest.webmanifest', './config.js',
  './assets/app.css', './assets/app.js', './data/content.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch {
    return (await cache.match(request)) || (fallbackUrl ? await cache.match(fallbackUrl) : null) || Response.error();
  }
}
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const update = fetch(request).then(response => { if (response?.ok) cache.put(request, response.clone()).catch(() => {}); return response; }).catch(() => null);
  return cached || (await update) || Response.error();
}
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') { event.respondWith(networkFirst(req, './index.html')); return; }
  if (/\.(?:js|css|html|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/config.js')) { event.respondWith(networkFirst(req)); return; }
  event.respondWith(staleWhileRevalidate(req));
});
self.addEventListener('push', event => {
  let data = { title: 'GRApro', body: 'Your short grammar tasks are ready.', url: './index.html', tag: 'grapro-reminder' };
  try { if (event.data) data = { ...data, ...event.data.json() }; } catch { if (event.data) data.body = event.data.text(); }
  event.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: data.tag || 'grapro-reminder', renotify: false, data: { url: data.url || './index.html' } }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './index.html', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const client of list) if (client.url.startsWith(self.location.origin) && 'focus' in client) { client.navigate(target); return client.focus(); }
    return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
  }));
});
