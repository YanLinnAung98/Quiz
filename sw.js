/* ရွှေဉာဏ်စမ်း service worker v29 — shell cache (heavy motion/audio/stage/intro
   lazy-load on demand and are runtime-cached), network-first navigation.
   GitHub Pages serves index.html/sw.js with max-age=600, so the page registers
   this worker with updateViaCache:"none" and checks for updates on load and
   whenever the tab becomes visible again (see assets/js/app.js). */
const CACHE = "shwequiz-v29";
const SHELL = ["./", "index.html",
  "assets/css/app.css?v=29", "data/questions.js?v=29",
  "assets/js/images.js?v=29",
  "assets/js/motion-player.js?v=29", "assets/js/preview.js?v=29",
  "assets/js/config.js?v=29", "assets/js/bgm.js?v=29",
  "assets/js/app.js?v=29", "assets/js/account.js?v=29", "assets/js/friends.js?v=29", "assets/js/pay.js?v=29", "assets/js/avatar.js?v=29", "assets/js/pay-config.js?v=29", "assets/js/stage-world.js?v=29",
  "assets/js/live.js?v=29",
  "manifest.webmanifest?v=29"];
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
