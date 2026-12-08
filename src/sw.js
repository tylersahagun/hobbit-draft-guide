// Offline support. Pages, styles and scripts are cached on first visit.
// Card images are cached as they are viewed, or all at once from "Save for offline use".
const VERSION = '__VERSION__';
const CORE = __CORE__;
const PAGES = `hobbit-pages-${VERSION}`;
const ART = 'hobbit-art-v1';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(PAGES).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('hobbit-pages-') && k !== PAGES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  if (event.data === 'version') event.source.postMessage({ version: VERSION });
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  // Card images never change: cache first.
  if (url.pathname.includes('/art/')) {
    event.respondWith(caches.open(ART).then(async cache => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }));
    return;
  }

  // Everything else: the network, unless it is slow or down and a saved copy exists.
  event.respondWith((async () => {
    const cache = await caches.open(PAGES);
    const saved = await cache.match(req, { ignoreSearch: true }) || await caches.match(req, { ignoreSearch: true });
    // no-cache: always ask the server whether a newer copy exists (cheap when nothing changed).
    const network = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    if (!saved) return network;
    network.catch(() => {});
    try {
      return await Promise.race([network, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 3500))]);
    } catch (err) {
      return saved;
    }
  })());
});
