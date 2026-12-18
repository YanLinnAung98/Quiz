/* ရွှေဉာဏ်စမ်း service worker — offline Solo အတွက် cache */
const CACHE = "shwequiz-v4";
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "assets/css/app.css",
  "assets/js/images.js",
  "assets/js/config.js",
  "assets/js/app.js",
  "assets/js/live.js",
  "assets/js/motion.js",
  "assets/js/motion-player.js",
  "assets/js/preview.js",
  "assets/img/icon.svg",
  "data/questions.js"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit =>
      hit || fetch(e.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      }).catch(() => caches.match("index.html"))
    )
  );
});
