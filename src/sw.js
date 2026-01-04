const CACHE_NAME = 'koffi-cafe-cache-v1';
const FILES_TO_CACHE = [
  './',
  './index.html',
  './styles.css',
  './renderer.js',
  './manifest.json',
  './koffi-logo.png' 
];

// Instala el Service Worker y guarda los archivos en la caché
self.addEventListener('install', (evt) => {
  evt.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('Cacheando archivos...');
      return cache.addAll(FILES_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Activa el Service Worker y limpia cachés antiguas
self.addEventListener('activate', (evt) => {
  evt.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(keyList.map((key) => {
        if (key !== CACHE_NAME) {
          console.log('Borrando caché antigua', key);
          return caches.delete(key);
        }
      }));
    })
  );
  self.clients.claim();
});

// Intercepta las peticiones y responde desde la caché si es posible
self.addEventListener('fetch', (evt) => {
  evt.respondWith(
    caches.match(evt.request).then((response) => {
      return response || fetch(evt.request);
    })
  );
});
