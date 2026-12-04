// Service Worker — VV Global PWA
const CACHE_NAME = "vv-global-v41";
const BASE = (self.location.pathname.replace(/\/js\/sw\.js$/, "") || "/").replace(/\/$/, "") || "/";
const APP_BASE = BASE === "/" ? "" : BASE;

self.addEventListener("install", function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll([
        APP_BASE + "/sucursal.html",
        APP_BASE + "/dashboard.html",
        APP_BASE + "/config.js",
        APP_BASE + "/manifest-sucursal.json",
        APP_BASE + "/manifest-dashboard.json",
        APP_BASE + "/styles/sucursal.css",
        APP_BASE + "/styles/dashboard.css",
        APP_BASE + "/styles/ui.css",
        APP_BASE + "/js/core.js",
        APP_BASE + "/js/ui.js",
        APP_BASE + "/js/fecha-input.js",
        APP_BASE + "/js/sucursal.js",
        APP_BASE + "/js/dashboard.js",
        APP_BASE + "/icons/icon-sucursal-192.png",
        APP_BASE + "/icons/icon-dashboard-192.png",
      ]);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME; })
            .map(function(k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("message", function(event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", function(event) {
  var url = event.request.url;

  // Siempre ir a la red para Firebase, fuentes y CDNs
  if (url.includes("firebase") ||
      url.includes("gstatic") ||
      url.includes("cloudflare") ||
      url.includes("fonts.googleapis") ||
      url.includes("fonts.gstatic")) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Network first: intentar red, caer en cache si falla
  event.respondWith(
    fetch(event.request)
      .then(function(response) {
        // Solo cachear respuestas válidas
        if (response && response.status === 200) {
          var clone = response.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, clone);
          });
        }
        return response;
      })
      .catch(function() {
        return caches.match(event.request).then(function(hit) {
          return hit || caches.match(event.request, { ignoreSearch: true });
        });
      })
  );
});