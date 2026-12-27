const CACHE = "gta-kanpur-v2";
const ASSETS = [
  "./", "./index.html", "./play.html",
  "./css/style.css", "./css/game.css",
  "./js/main.js", "./js/analytics.js", "./js/game.js",
  "./manifest.json", "./assets/img/icon.svg"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request).then(cached => cached || fetch(e.request).catch(() => caches.match("./index.html"))));
});
