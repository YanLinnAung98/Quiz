/* ရွှေဉာဏ်စမ်း service worker v20 — shell cache, network-first navigation.
   GitHub Pages serves index.html/sw.js with max-age=600, so the page registers
   this worker with updateViaCache:"none" and checks for updates on load and
   whenever the tab becomes visible again (see assets/js/app.js). */
const CACHE = "shwequiz-v20";
const SHELL = ["./", "index.html",
  "assets/css/app.css?v=20", "data/questions.js?v=20",
  "assets/js/images.js?v=20", "assets/js/motion.js?v=20",
  "assets/js/motion-player.js?v=20", "assets/js/preview.js?v=20",
  "assets/js/config.js?v=20", "assets/js/bgm.js?v=20",
  "assets/js/app.js?v=20", "assets/js/account.js?v=20", "assets/js/friends.js?v=20", "assets/js/stage-world.js?v=20",
  "assets/js/live.js?v=20", "assets/js/stage.js?v=20",
  "assets/js/intro.js?v=20", "assets/js/audio-pack.js?v=20",
  "manifest.webmanifest?v=20"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(
    ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const isNav = e.request.mode === "navigate";
  /* Navigation: always revalidate against the network so a fresh deploy is
     picked up immediately; fall back to the cached shell when offline. */
  const req = isNav ? new Request(e.request, { cache: "no-cache" }) : e.request;
  e.respondWith(fetch(req).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })
    .then(hit => hit || (isNav ? caches.match("index.html", { ignoreSearch: true }) : Response.error()))));
});
