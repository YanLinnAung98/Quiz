"use strict";
/* ရွှေဉာဏ်စမ်း Live preview v8 — TV studio world-camera (Yan approved staging)
   Fixed stage world; camera (focus+zoom) only moves, so stage + host +
   environment grow/recede together. Host on center round platform,
   contestants on red carpet, zones က/ခ flanking carpet. No pagoda.
   Host လူနာမည် မပါ။ Skip ရသည်။ */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MM = "၀၁၂၃၄၅၆၇၈၉";
  const mmNum = n => String(Number(n).toLocaleString("en-US")).replace(/\d/g, d => MM[d]);
  const CARPET = [
    { x: 318, y: 1272 }, { x: 428, y: 1258 }, { x: 572, y: 1258 }, { x: 682, y: 1272 },
    { x: 352, y: 1448 }, { x: 462, y: 1462 }, { x: 562, y: 1462 }, { x: 660, y: 1448 },
    { x: 258, y: 1252 }, { x: 742, y: 1252 }
  ];

  function play(container, opts) {
    opts = opts || {};
    const players = (opts.players || []).slice(0, 10);
    const prize = opts.prize || 5000;
    const speed = opts.speed || 1;
    const onDone = opts.onDone || function () {};
    const root = document.createElement("div");
    root.className = "pv8";
    const actors = players.map((p, i) => {
      const img = (window.SQ_IMG && SQ_IMG["char-" + (p.char || "taikpon")]) || "";
      const sp = CARPET[i] || CARPET[0];
      return `<div class="pv8-actor" style="left:${sp.x}px;top:${sp.y}px">
        <img src="${img}" alt="" data-motion="${esc(p.char || "taikpon")}:idle">
        <span>${esc(p.name || "")}</span></div>`;
    }).join("");
    root.innerHTML = `
      <div class="pv8-world">
        <img class="pv8-bg" alt="">
        <div class="pv8-sign"><b>ရွှေဉာဏ်စမ်း</b><span>LIVE SHOW</span></div>
        <div class="pv8-zone a"><b>က</b></div>
        <div class="pv8-zone b"><b>ခ</b></div>
        <div class="pv8-host"><img alt=""></div>
        <div class="pv8-bubble">ရွှေဉာဏ်စမ်း Live Show မှ ကြိုဆိုပါတယ်။ ဆု ◉ ${mmNum(prize)}</div>
        ${actors}
      </div>
      <div class="pv8-dim"></div>
      <div class="pv8-progress"><i></i></div>
      <button class="pv8-skip" type="button">ကျော်သွားမယ် ›</button>`;
    container.appendChild(root);
    const q = s => root.querySelector(s);
    const world = q(".pv8-world"), bg = q(".pv8-bg");
    const setBg = () => { if (window.SQ_STAGE) bg.src = SQ_STAGE.studio; };
    if (window.SQ_STAGE) setBg();
    else {
      const sc = document.createElement("script");
      sc.src = "assets/js/stage.js?v=20"; sc.onload = setBg;
      document.head.appendChild(sc);
    }
    const hostImg = q(".pv8-host img");
    if (window.SQ_IMG) hostImg.src = SQ_IMG["host-wave"];
    if (window.SQMotion) {
      SQMotion.mount(hostImg, "host", "wave", { height: 330 });
      SQMotion.syncContainer(root);
    }
    /* world-camera: element world coords fixed; camera focus+zoom only.
       Screen = centre + (world - focus) * k, k from container width. */
    const cam = { fx: 500, fy: 1085, zoom: 1.55 };
    let camFrom = { ...cam }, camTo = { ...cam }, camStart = 0, camDur = 1;
    const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    function renderCam(now) {
      const t = Math.min(1, (now - camStart) / camDur);
      const e = ease(t);
      cam.fx = camFrom.fx + (camTo.fx - camFrom.fx) * e;
      cam.fy = camFrom.fy + (camTo.fy - camFrom.fy) * e;
      cam.zoom = camFrom.zoom + (camTo.zoom - camFrom.zoom) * e;
      const W = container.clientWidth || 390, H = container.clientHeight || 844;
      const k = (W / 1000) * cam.zoom;
      // world box centre = local (500,675) at container centre;
      // translate so camera focus lands at container centre
      const tx = (500 - cam.fx) * k, ty = (675 - cam.fy) * k;
      world.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${k})`;
      if (!done) requestAnimationFrame(renderCam);
    }
    function moveCam(to, durMs) {
      camFrom = { ...cam }; camTo = to;
      camStart = performance.now(); camDur = Math.max(1, durMs * speed);
    }
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms * speed));
    let done = false;
    function finish() {
      if (done) return; done = true;
      timers.forEach(clearTimeout);
      root.classList.add("pv8-out");
      setTimeout(() => { root.remove(); onDone(); }, 420 * speed);
    }
    q(".pv8-skip").onclick = finish;
    const TOTAL = 12000;
    const bar = q(".pv8-progress i");
    bar.style.transition = `transform ${TOTAL * speed}ms linear`;
    requestAnimationFrame(now => { bar.style.transform = "scaleX(1)"; renderCam(now); });

    /* ၁ — wide establishing: studio + host platform + carpet */
    later(() => { q(".pv8-dim").classList.add("on"); }, 2600);
    /* ၂ — lights dim, dolly-in host close-up on round platform */
    later(() => {
      q(".pv8-dim").classList.remove("on");
      moveCam({ fx: 500, fy: 1005, zoom: 2.3 }, 3000);
      q(".pv8-bubble").classList.add("on");
      if (window.SQMotion) SQMotion.setSeq(hostImg, "wave", { restart: true });
    }, 3400);
    /* ၃ — pull-back: stage + host + contestants on carpet recede together */
    later(() => {
      moveCam({ fx: 500, fy: 1085, zoom: 1.45 }, 3200);
      q(".pv8-bubble").classList.remove("on");
      root.querySelectorAll(".pv8-zone").forEach(z => { z.style.opacity = 1; });
      if (window.SQMotion) SQMotion.setSeq(hostImg, "talk");
      else if (window.SQ_IMG) hostImg.src = SQ_IMG["host-talk"];
    }, 7000);
    later(finish, TOTAL);
    return { skip: finish, root };
  }
  window.SQPreview = { play };
})();
