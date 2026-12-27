"use strict";
/* ရွှေဉာဏ်စမ်း motion player — movie-frame (drawn only, morph မပါ)
   Yan demo v2 အနားသတ်ကို အတည်ပြုပြီး "24 frame သုံး" ဟု ညွှန်ကြားခဲ့သည်။
   - 24-frame timeline @24fps on ones; hold frame များကို seq.order ဖြင့်
     ညွှန်းသည် (unique drawing သာ sheet ထဲ သိမ်းသည်)
   - Accumulator ကို vsync timestamp ဖြင့် ချိန်သည်
   - IntersectionObserver ဖြင့် မြင်ရသော canvas သာ ဆွဲသည် (offsetParent layout read မရှိ)
   - တစ်� tick လျှင် canvas အများဆုံး ၈ ခုသာ ဆွဲသည်၊ tab ဖုံးထားရင် ရပ်သည်
   - Sheet ကို လိုအပ်သော character အတွက်သာ decode လုပ်သည် (အကုန် ကြိုမဖွင့်)
   - PNG-transform မသုံး — frame တစ်ခုချင်း ဆွဲပြခြင်းသာ */
(function () {
  /* v27 lazy: motion.js (1.3MB) loads on first mount, not at boot.
     Static character images show until drawn frames arrive. */
  let DATA = window.SQ_MOTION || null;
  let dataLoading = false;
  const pendingMounts = [];
  function ensureData() {
    if (DATA || dataLoading) return;
    dataLoading = true;
    const sc = document.createElement("script");
    sc.src = "assets/js/motion.js?v=32";
    sc.onload = () => {
      DATA = window.SQ_MOTION || {};
      pendingMounts.splice(0).forEach(m => {
        if (m.el && m.el.isConnected) mount(m.el, m.charId, m.seq, m.opts);
      });
      document.querySelectorAll("[data-motion]").forEach(el => {
        const box = el.closest("section") || document.body;
        if (box) syncContainer(box);
      });
    };
    sc.onerror = () => { dataLoading = false; };
    document.head.appendChild(sc);
  }
  const sheets = {};
  const handles = new Map();
  const MAX_DRAW_PER_TICK = 8;
  let rafId = null, lastNow = 0;
  const stats = { drawn: 0, uniqueFrames: 0, startedAt: 0, intervals: [] };
  /* v16 natural retiming (Yan: login host too fast). Drawn frames only, no
     morph: same 24-frame timelines played slower with rest pauses, so the
     host waves/talks like a person instead of a fast loop.
     wave: 24f @8fps = 3.0s + 0.8s rest  | talk: 24f @10fps = 2.4s + 1.1s rest
     celebrate (all chars): 24f @12fps = 2.0s (was 24fps = 1.0s). */
  const TIMING = {
    host: { wave: { fps: 8, pause: 800 }, talk: { fps: 10, pause: 1100 },
            idle: { fps: 8, pause: 0 }, celebrate: { fps: 12, pause: 400 } },
    "*": { idle: { fps: 8, pause: 0 }, celebrate: { fps: 12, pause: 300 } }
  };
  function timingOf(h) {
    const t = (TIMING[h.charId] || {})[h.seq] || (TIMING["*"] || {})[h.seq];
    if (t) return t;
    return { fps: (seqOf(h) || {}).fps || 12, pause: 0 };
  }

  const io = ("IntersectionObserver" in window)
    ? new IntersectionObserver(entries => {
        entries.forEach(e => { const h = handles.get(e.target); if (h) h.visible = e.isIntersecting; });
      }, { rootMargin: "40px" })
    : null;

  function loadSheet(charId) {
    if (sheets[charId]) return sheets[charId];
    const meta = DATA && DATA[charId];
    if (!meta) return null;
    const img = new Image();
    const entry = { img, ready: false, meta };
    img.onload = () => { entry.ready = true; };
    img.src = meta.sheet;
    if (img.decode) img.decode().then(() => { entry.ready = true; }).catch(() => {});
    sheets[charId] = entry;
    return entry;
  }

  function seqOf(h) {
    const meta = DATA && DATA[h.charId];
    return meta && (meta.seqs[h.seq] || meta.seqs.idle);
  }
  function startSeq(h, seq, now) {
    h.seq = seq;
    h.acc = 0; h.lastIdx = -1; h.drawnOnce = false;
    const t = timingOf(h);
    h.frameMs = 1000 / t.fps;
    h.pauseMs = t.pause || 0;
    /* v31: drawn idle breathing/blink — no CSS scale breathing (PNG transform) */
    if (h.canvas) h.canvas.classList.remove("sq-breathe");
  }
  function draw(h) {
    const entry = sheets[h.charId];
    if (!entry || !entry.ready) return;
    const meta = entry.meta, seq = seqOf(h);
    if (!seq) return;
    let idx;
    if (seq.loop && h.pauseMs) {
      const cycle = seq.n * h.frameMs + h.pauseMs;
      const t = (h.acc + h.phase * h.frameMs) % cycle;
      idx = Math.min(seq.n - 1, Math.floor(t / h.frameMs)); /* rest hold on last frame */
    } else {
      idx = Math.floor(h.acc / h.frameMs) + h.phase;
      if (seq.loop) idx %= seq.n;
    }
    if (!seq.loop && idx >= seq.n) {
      const then = h.then || seq.then;
      if (then && then !== h.seq && meta.seqs[then]) { h.then = null; h.phase = 0; startSeq(h, then); return draw(h); }
      idx = seq.n - 1;
    }
    if (idx === h.lastIdx && h.drawnOnce) return;
    h.lastIdx = idx; h.drawnOnce = true;
    const ctx = h.ctx;
    const fi = seq.order ? seq.order[idx] : idx;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, h.canvas.width, h.canvas.height);
    ctx.drawImage(entry.img, fi * meta.fw, seq.row * meta.fh, meta.fw, meta.fh,
      0, 0, h.canvas.width, h.canvas.height);
    stats.drawn++; stats.uniqueFrames++;
  }
  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (!lastNow) { lastNow = now; return; }
    let dt = now - lastNow; lastNow = now;
    if (dt > 250) dt = 250; // tab ပြန်ပေါ်လာချိန် frame ခုန်မသွားစေရန်
    if (stats.intervals.length < 600) stats.intervals.push(dt);
    if (document.hidden) return;
    if (document.body && document.body.classList.contains("sq-reduce-motion")) return;
    let budget = MAX_DRAW_PER_TICK;
    handles.forEach(h => {
      if (!h.canvas.isConnected) { if (io) io.unobserve(h.canvas); handles.delete(h.canvas); return; }
      if (!h.visible) return;
      h.acc += dt;
      if (budget > 0) { budget--; draw(h); }
    });
  }
  function ensureClock() {
    if (!rafId) { stats.startedAt = performance.now(); lastNow = 0; rafId = requestAnimationFrame(tick); }
  }
  document.addEventListener("visibilitychange", () => { lastNow = 0; });

  function mount(imgEl, charId, seq, opts) {
    opts = opts || {};
    if (!imgEl) return null;
    if (imgEl.classList && imgEl.classList.contains("sq-head-photo")) return null; /* v28 user photo wins */
    /* v35 reduce-animation: static image only, no drawn-frame loop */
    if (document.body && document.body.classList.contains("sq-reduce-motion")) return null;
    if (!DATA) { ensureData(); pendingMounts.push({ el: imgEl, charId, seq, opts }); return { pending: true }; }
    if (!DATA[charId]) return null;
    const existing = findHandle(imgEl);
    if (existing) {
      if (existing.charId !== charId) setChar(imgEl, charId, seq);
      else if (seq && existing.seq !== seq) setSeq(imgEl, seq, opts);
      return existing;
    }
    loadSheet(charId);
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
    const handle = { canvas, ctx: canvas.getContext("2d", { alpha: true }), imgEl, charId,
      seq: seq || "idle", then: opts.then || null, acc: 0, frameMs: 1000 / 12,
      phase: Math.floor(Math.random() * 24), lastIdx: -1, drawnOnce: false, visible: true };
    startSeq(handle, handle.seq);
    handle.phase = (seqOf(handle) && seqOf(handle).loop) ? Math.floor(Math.random() * 24) : 0;
    canvas._sqHandle = handle;
    handles.set(canvas, handle);
    if (io) io.observe(canvas);
    ensureClock();
    draw(handle);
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
    if (!h || !DATA || !DATA[h.charId] || !DATA[h.charId].seqs[seq]) return false;
    if (h.seq === seq && !(opts && opts.restart)) return true;
    h.then = (opts && opts.then) || null;
    h.phase = 0;
    startSeq(h, seq);
    draw(h);
    return true;
  }
  function setChar(el, charId, seq) {
    const h = findHandle(el);
    if (!h || !DATA || !DATA[charId]) return false;
    h.charId = charId;
    loadSheet(charId);
    h.phase = 0;
    startSeq(h, seq || h.seq);
    draw(h);
    return true;
  }
  function unmount(el) {
    const h = findHandle(el);
    if (!h) return;
    if (io) io.unobserve(h.canvas);
    handles.delete(h.canvas);
    h.canvas.remove();
    if (h.imgEl) { h.imgEl.style.display = ""; delete h.imgEl.dataset.motionMounted; }
  }
  function syncContainer(container) {
    if (!container) return;
    if (!DATA) { ensureData(); return; }
    const wanted = new Set();
    container.querySelectorAll("[data-motion]").forEach(el => {
      const [charId, seq] = el.dataset.motion.split(":");
      const hgt = parseInt(el.dataset.motionH, 10) || undefined;
      let h = findHandle(el);
      if (!h) h = mount(el, charId, seq || "idle", { height: hgt });
      else {
        if (h.charId !== charId) setChar(el, charId, seq || "idle");
        else if (seq && h.seq !== seq && h.seq !== "celebrate" &&
                 !(h.seq === "thinkhold" && seq === "think")) setSeq(el, seq);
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
    available: charId => !DATA || !!DATA[charId], /* optimistic until lazy load */
    stats: () => ({ drawn: stats.drawn, uniqueFrames: stats.uniqueFrames,
      seconds: stats.startedAt ? (performance.now() - stats.startedAt) / 1000 : 0,
      activeCanvases: handles.size,
      visibleCanvases: [...handles.values()].filter(h => h.visible).length,
      intervals: stats.intervals.slice() }),
    resetStats: () => { stats.drawn = 0; stats.uniqueFrames = 0; stats.intervals = []; stats.startedAt = performance.now(); },
    timing: () => JSON.parse(JSON.stringify(TIMING))
  };
})();
