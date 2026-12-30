const CACHE = 'satici-v85';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'vendor/supabase.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
const IMG = 'eloria-img-v1';
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== IMG).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Always ask the server first, skipping the browser's HTTP cache, so a new version shows at once; fall back to the saved copy offline.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // product photos never change at a given address (a new photo gets a new name): keep them on the phone
  if (url.pathname.includes('/storage/v1/object/public/product-images/')) {
    e.respondWith(caches.open(IMG).then((c) => c.match(e.request).then((hit) => hit || fetch(url.href, { mode: 'cors', credentials: 'omit' }).then((r) => {
      if (r.ok) c.put(e.request, r.clone()).then(trimImages);
      return r;
    }))));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(url.href, { cache: 'no-cache' }).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});

// keep the photo store small: at most 300 pictures, oldest out first
function trimImages() { caches.open(IMG).then((c) => c.keys().then((ks) => { if (ks.length > 300) return Promise.all(ks.slice(0, ks.length - 300).map((k) => c.delete(k))); })); }

// price-drop notices from the server; a tap opens the product on Birmarket
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* empty message */ }
  e.waitUntil(self.registration.showNotification(d.title || 'EloriaStore', { body: d.body || '', tag: d.tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url } }));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.openWindow(e.notification.data?.url || './')); });
