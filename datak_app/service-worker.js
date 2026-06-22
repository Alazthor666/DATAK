// DATAK Inmobiliaria · Captación — Service Worker
// Cachea los archivos de la app para que funcione sin conexión.

const CACHE_NAME = "datak-captacion-v2";
const ASSETS = [
  "./index.html",
  "./app.js",
  "./colonias.js",
  "./manifest.webmanifest",
  "./lib/xlsx.full.min.js",
  "./lib/docx.umd.js",
  "./lib/leaflet/leaflet.js",
  "./lib/leaflet/leaflet.css",
  "./lib/leaflet/images/marker-icon.png",
  "./lib/leaflet/images/marker-icon-2x.png",
  "./lib/leaflet/images/marker-shadow.png",
  "./brand/logo-light-text.png",
  "./brand/logo-dark-text.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // Google Identity / Drive y tiles de OpenStreetMap: siempre red, nunca cache
  // (son dominios externos; la condición de abajo ya los excluye del cacheo,
  // esto solo evita que se sirvan stale desde cache si existieran).
  if (req.url.includes("googleapis.com") || req.url.includes("google.com")) {
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res.ok && req.url.startsWith(self.location.origin)) {
            const resClone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return res;
        })
        .catch(() => cached);
    })
  );
});
