// Service worker minimal : l'app se lance hors ligne (les appels Google passent par le réseau).
const CACHE = "midi-v2";
const ASSETS = ["./", "index.html", "style.css", "app.js", "parse.js", "session.js", "ics.js", "gcal.js", "view.js", "drag.js",
  "manifest.webmanifest", "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  // Réseau d'abord (toujours à jour), cache en secours hors ligne.
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        // On ne garde en cache que les réponses réussies (jamais un 404 ou une erreur serveur).
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(event.request)) ?? Response.error()),
  );
});
