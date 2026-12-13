// Offline support. Page, code and data are fetched from the network first and
// fall back to the cache only when offline, so a new version shows up on the
// next launch. Audio is served from the cache first and refreshed in the
// background. Bump VERSION to force every phone to drop the old cache.
const VERSION = 'v5';
const CACHE = `otiyot-${VERSION}`;

const LETTER_IDS = ['alef', 'bet', 'gimel', 'dalet', 'he', 'vav', 'zayin', 'het',
  'tet', 'yud', 'kaf', 'lamed', 'mem', 'nun', 'samekh', 'ayin', 'pe', 'tsadi',
  'kuf', 'resh', 'shin', 'tav'];

const PRECACHE = [
  './', 'index.html', 'css/style.css', 'js/main.js', 'js/game.js', 'js/audio.js',
  'data/letters.json', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...LETTER_IDS.map((id) => `audio/${id}.mp3`),
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('otiyot-') && k !== CACHE).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Skip the browser's HTTP cache so a fresh deploy is seen right away.
  const network = fetch(event.request, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) {
      const copy = res.clone();
      await caches.open(CACHE).then((c) => c.put(event.request, copy));
    }
    return res;
  });

  if (url.pathname.includes('/audio/')) {
    // Audio: cache first, refresh in the background.
    event.waitUntil(network.catch(() => {}));
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || network),
    );
    return;
  }

  // Everything else: network first, cache when offline.
  event.respondWith(
    network.catch(() => caches.match(event.request, { ignoreSearch: true })
      .then((cached) => cached || Response.error())),
  );
});
