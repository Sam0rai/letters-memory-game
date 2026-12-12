// Offline support. Every file is cached on first visit. Afterwards the cached
// copy is served at once and refreshed from the network in the background,
// so a changed file (a new recording, say) shows up on the next launch.
// Bump VERSION to force every phone to drop the old cache.
const VERSION = 'v2';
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
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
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
  const network = fetch(event.request).then(async (res) => {
    if (res.ok) await caches.open(CACHE).then((c) => c.put(event.request, res.clone()));
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true })
      .then((cached) => cached || network),
  );
});
