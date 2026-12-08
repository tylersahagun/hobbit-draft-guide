// Offline support. Pages, styles and scripts are cached on first visit.
// Card images are cached as they are viewed, or all at once from "Save for offline use".
const VERSION = 'mxe4c9sv';
const CORE = ["./","index.html","01-new-to-draft-start-here.html","02-keywords-and-mechanics.html","03-the-five-decks.html","04-learn-these-cards-first.html","05-how-to-pick-and-change-colors.html","06-build-your-40.html","07-play-your-games.html","08-practice-picks.html","09-table-cheat-sheet.html","hob-bg-deck.html","hob-bg-black-green-wolves.html","hob-br-deck.html","hob-br-black-red-goblins.html","hob-ug-deck.html","hob-ug-green-blue-elves.html","hob-wr-deck.html","hob-wr-red-white-dwarves.html","hob-wu-deck.html","hob-wu-white-blue-humans.html","hob-gallery-black.html","hob-gallery-blue.html","hob-gallery-colorless-and-artifacts.html","hob-gallery-gold-and-hybrid.html","hob-gallery-green.html","hob-gallery-lands.html","hob-gallery-red.html","hob-gallery-white.html","hobbit-archetype-map.html","hobbit-card-gallery.html","hobbit-draft-worksheet.html","hobbit-pivot-map.html","hobbit-quick-start.html","hobbit-results-and-sources.html","assets/app.css","assets/app.js","assets/apple-touch-icon.png","assets/canvas.js","assets/icon-192.png","assets/icon-512.png","assets/search-index.js","manifest.webmanifest","assets/offline-list.js"];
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
