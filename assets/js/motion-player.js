"use strict";
/* ရွှေဉာဏ်စမ်း cinematic motion player
   - Frame sequences (assets/js/motion.js) ကို 24fps "on ones" ဖြင့် ပြသည်
   - Shared rAF clock တစ်ခု၊ screen ပေါ်မမြင်ရရင် pause လုပ်သည်
   - Motion မရရင် မူလ static img ကို fallback အဖြစ် ထားသည်
   - Character ကို PNG-transform မလုပ်ပါ — frame တစ်ခုချင်း ဆွဲပြခြင်းသာ */
(function () {
  const DATA = window.SQ_MOTION || {};
  const sheets = {};   // charId -> {img, ready}
  const handles = new Map(); // canvas -> handle
  let rafId = null, lastTick = 0;
  const stats = { drawn: 0, uniqueFrames: 0, startedAt: 0, lastIndexByCanvas: new WeakMap() };

  function loadSheet(charId) {
    if (sheets[charId]) return sheets[charId];
    const meta = DATA[charId];
    if (!meta) return null;
    const img = new Image();
    const entry = { img, ready: false, meta };
    img.onload = () => { entry.ready = true; };
    img.src = meta.sheet;
    if (img.decode) img.decode().then(() => { entry.ready = true; }).catch(() => {});
    sheets[charId] = entry;
    return entry;
  }
  Object.keys(DATA).forEach(loadSheet);

  function draw(h, now) {
    const entry = sheets[h.charId];
    if (!entry || !entry.ready) return;
    const meta = entry.meta;
    const seq = meta.seqs[h.seq] || meta.seqs.idle;
    if (!seq) return;
    const fps = seq.fps || 24;
    const elapsed = (now - h.startedAt) / 1000;
    let idx = Math.floor(elapsed * fps) + h.phase;
    if (seq.loop) idx = idx % seq.n;
    else if (idx >= seq.n) {
      if (h.then && h.then !== h.seq) { setSeq(h.canvas, h.then); return; }
      idx = seq.n - 1;
    }
    if (idx === h.lastIdx && h.drawnOnce) return;
    h.lastIdx = idx; h.drawnOnce = true;
    const ctx = h.canvas.getContext("2d");
    ctx.clearRect(0, 0, h.canvas.width, h.canvas.height);
    ctx.drawImage(entry.img, idx * meta.fw, seq.row * meta.fh, meta.fw, meta.fh,
      0, 0, h.canvas.width, h.canvas.height);
    stats.drawn++;
    const prev = stats.lastIndexByCanvas.get(h.canvas);
    const key = h.charId + ":" + h.seq + ":" + idx;
    if (prev !== key) { stats.uniqueFrames++; stats.lastIndexByCanvas.set(h.canvas, key); }
  }
  function tick(now) {
    rafId = requestAnimationFrame(tick);
    lastTick = now; // frame index မပြောင်းရင် draw() က ကျော်သွားသည် — 24fps တိကျစေရန် throttle မလုပ်
    handles.forEach(h => {
      if (!h.canvas.isConnected) { handles.delete(h.canvas); return; }
      if (h.canvas.offsetParent === null && h.canvas.style.display !== "block") return;
      draw(h, now);
    });
  }
  function ensureClock() {
    if (!rafId) { stats.startedAt = performance.now(); rafId = requestAnimationFrame(tick); }
  }

  /* img element နေရာမှာ canvas တပ် — img က fallback အဖြစ် DOM ထဲ ကျန်သည် */
  function mount(imgEl, charId, seq, opts) {
    opts = opts || {};
    if (!imgEl || !DATA[charId]) return null;
    const existing = findHandle(imgEl);
    if (existing) {
      if (existing.charId !== charId) setChar(imgEl, charId, seq);
      else if (seq && existing.seq !== seq) setSeq(imgEl, seq, opts);
      return existing;
    }
    const meta = DATA[charId];
    const canvas = document.createElement("canvas");
    canvas.className = (imgEl.className ? imgEl.className + " " : "") + "motion-canvas";
    if (imgEl.id) canvas.dataset.motionFor = imgEl.id;
    canvas.width = meta.fw; canvas.height = meta.fh;
    if (opts.height) {
      canvas.style.height = opts.height + "px";
      canvas.style.width = Math.round(opts.height * meta.fw / meta.fh) + "px";
    }
    if (opts.style) canvas.style.cssText += opts.style;
    imgEl.insertAdjacentElement("afterend", canvas);
    imgEl.style.display = "none";
    imgEl.dataset.motionMounted = "1";
    const handle = {
      canvas, imgEl, charId, seq: seq || "idle", then: opts.then || null,
      startedAt: performance.now(), phase: Math.floor(Math.random() * 12),
      lastIdx: -1, drawnOnce: false
    };
    canvas._sqHandle = handle;
    handles.set(canvas, handle);
    ensureClock();
    draw(handle, performance.now());
    return handle;
  }
  function findHandle(el) {
    if (!el) return null;
    if (el._sqHandle) return el._sqHandle;
    let found = null;
    handles.forEach(h => { if (h.imgEl === el || h.canvas === el) found = h; });
    return found;
  }
  function setSeq(el, seq, opts) {
    const h = findHandle(el);
    if (!h) return false;
    if (h.seq === seq && !(opts && opts.restart)) return true;
    h.seq = seq;
    h.then = (opts && opts.then) || null;
    h.startedAt = performance.now();
    h.phase = 0; h.lastIdx = -1; h.drawnOnce = false;
    draw(h, performance.now());
    return true;
  }
  function setChar(el, charId, seq) {
    const h = findHandle(el);
    if (!h || !DATA[charId]) return false;
    h.charId = charId;
    loadSheet(charId);
    if (seq) h.seq = seq;
    h.startedAt = performance.now(); h.lastIdx = -1; h.drawnOnce = false;
    draw(h, performance.now());
    return true;
  }
  function unmount(el) {
    const h = findHandle(el);
    if (!h) return;
    handles.delete(h.canvas);
    h.canvas.remove();
    if (h.imgEl) { h.imgEl.style.display = ""; delete h.imgEl.dataset.motionMounted; }
  }
  /* container ထဲက [data-motion] element များကို mount လုပ်ပြီး မရှိတော့တာတွေ ရှင်း */
  function syncContainer(container) {
    if (!container) return;
    const wanted = new Set();
    container.querySelectorAll("[data-motion]").forEach(el => {
      const [charId, seq] = el.dataset.motion.split(":");
      const hgt = parseInt(el.dataset.motionH, 10) || undefined;
      let h = findHandle(el);
      if (!h) h = mount(el, charId, seq || "idle", { height: hgt });
      else {
        if (h.charId !== charId) setChar(el, charId, seq || "idle");
        else if (seq && h.seq !== seq && h.seq !== "celebrate") setSeq(el, seq);
        if (hgt) { h.canvas.style.height = hgt + "px"; h.canvas.style.width = Math.round(hgt * DATA[charId].fw / DATA[charId].fh) + "px"; }
      }
      if (h) wanted.add(h.canvas);
    });
    Array.from(handles.values()).forEach(h => {
      if (container.contains(h.canvas) && !wanted.has(h.canvas)) unmount(h.imgEl);
    });
  }
  window.SQMotion = {
    mount, setSeq, setChar, unmount, syncContainer,
    available: charId => !!DATA[charId],
    stats: () => ({
      drawn: stats.drawn, uniqueFrames: stats.uniqueFrames,
      seconds: stats.startedAt ? (performance.now() - stats.startedAt) / 1000 : 0,
      activeCanvases: handles.size
    }),
    resetStats: () => { stats.drawn = 0; stats.uniqueFrames = 0; stats.startedAt = performance.now(); }
  };
})();
