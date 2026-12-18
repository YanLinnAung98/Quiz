/* ရွှေဉာဏ်စမ်း service worker — shell cache only (motion/images lazy) */
const CACHE = "shwequiz-v10";
const SHELL = ["./", "index.html", "assets/css/app.css", "data/questions.js",
  "assets/js/images.js", "assets/js/motion.js", "assets/js/motion-player.js",
  "assets/js/preview.js", "assets/js/config.js", "assets/js/bgm.js",
  "assets/js/app.js", "assets/js/live.js", "manifest.webmanifest"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
