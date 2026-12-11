const CACHE = 'english-cards-static-v3-6-0';

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './storage.js',
  './backup.js',
  './collection.js',
  './categories.js',
  './list.js',
  './data-ui.js',
  './manifest.webmanifest',
  './icons/logo.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-180.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          ASSETS.map(
            (asset) =>
              new Request(new URL(asset, self.location.href), {
                cache: 'reload',
              }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) =>
                  key.startsWith('english-cards-static-') && key !== CACHE,
              )
              .map((key) => caches.delete(key)),
          ),
        ),
      self.clients.claim(),
    ]),
  );
});

self.addEventListener('fetch', (event) => {
  if (
    event.request.method !== 'GET' ||
    new URL(event.request.url).origin !== self.location.origin
  ) {
    return;
  }

  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.match(event.request, {
          ignoreSearch: event.request.mode === 'navigate',
        }),
      )
      .then((hit) => hit || fetch(event.request)),
  );
});
