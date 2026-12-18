"use strict";
/* Live Show world-camera renderer — direct port of approved design demo
   (live-show-camera-design.html). Fixed world, camera (focus+zoom) only moves.
   Driven by real server/demo state via SQWorld.update(V, helpers).
   Game UI = TV overlays on top of the design scene. */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let root = null, world = null, els = [], cam = { fx: 545, fy: 1105, zoom: 1.12 },
      camFrom = { ...cam }, camTo = { ...cam }, camStart = 0, scene = "lobby",
      actors = {}, cards = {}, hostEl = null, bubbleEl = null, zoneA = null, zoneB = null,
      sigA = null, sigB = null, beams = [], doorEl = null, countEl = null, confEl = null,
      lastKey = "", rafId = null, preview = null, fitW = false,
      specMode = false, camShot = -1, camShotAt = 0, curPhase = "";
  const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  /* v14 decor helpers — pure SVG/CSS, transform+opacity animation only */
  let ledSeq = 0;
  function ledSvg() {
    const u = ++ledSeq;
    let stars = "";
    for (let i = 0; i < 42; i++)
      stars += `<circle class="st" cx="${(i * 173) % 1000}" cy="${(i * 97) % 420}" r="${2 + (i % 3)}" style="animation-delay:${(i % 7) * .45}s"/>`;
    return `<svg class="w-ledsvg" viewBox="0 0 1000 460" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="sqGold${u}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#f59e0b" stop-opacity="0"/><stop offset=".35" stop-color="#fcd34d"/>
        <stop offset=".62" stop-color="#fff7d6"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></linearGradient>
      <linearGradient id="sqBlue${u}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#2563eb" stop-opacity="0"/><stop offset=".5" stop-color="#60a5fa"/>
        <stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs>
      ${stars}
      <g class="wave w1"><path d="M-60 330 C 220 190, 420 420, 700 300 S 1020 150, 1080 210" fill="none" stroke="url(#sqGold${u})" stroke-width="17" stroke-linecap="round" opacity=".85"/>
      <path d="M-60 368 C 240 235, 440 452, 720 335 S 1020 195, 1080 250" fill="none" stroke="url(#sqGold${u})" stroke-width="7" stroke-linecap="round" opacity=".55"/></g>
      <g class="wave w2"><path d="M-60 120 C 260 240, 520 40, 800 150 S 1040 300, 1080 260" fill="none" stroke="url(#sqBlue${u})" stroke-width="13" stroke-linecap="round" opacity=".7"/>
      <path d="M-60 82 C 280 195, 540 6, 820 112 S 1040 252, 1080 216" fill="none" stroke="url(#sqGold${u})" stroke-width="6" stroke-linecap="round" opacity=".5"/></g>
    </svg>`;
  }
  function bulbsHtml(n, rx, ry) {
    let s = "";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      s += `<i style="left:${(50 + Math.cos(a) * rx).toFixed(1)}%;top:${(50 + Math.sin(a) * ry).toFixed(1)}%;animation-delay:${(i % 2) * .55}s"></i>`;
    }
    return `<div class="w-bulbs">${s}</div>`;
  }
  function audSvg() {
    let s = "";
    for (let i = 0; i < 11; i++) {
      const x = 14 + i * 40, y = 34 + (i % 3) * 7, r = 15 + (i % 4) * 2;
      s += `<circle cx="${x}" cy="${y}" r="${r}"/><ellipse cx="${x}" cy="${y + 38}" rx="${r + 13}" ry="26"/>`;
      if (i % 3 === 1) s += `<rect class="ph" x="${x + r - 2}" y="${y - 26}" width="7" height="13" rx="2" style="animation-delay:${i * .37}s"/>`;
    }
    return `<svg viewBox="0 0 430 84" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
  }
  function add(html, x, y, w, h, z, zi, sc) {
    const e = document.createElement("div"); e.className = "w-el";
    e.style.width = w + "px"; e.style.height = h + "px"; e.style.zIndex = zi;
    e.innerHTML = "<div>" + html + "</div>"; world.appendChild(e);
    const o = { e, x, y, w, h, z, scene: sc, tx: x, ty: y, fx: x, fy: y, walkStart: 0 };
    els.push(o); return o;
  }
  function build() {
    if (root) return;
    root = document.createElement("div"); root.id = "sqWorld";
    root.innerHTML = `<div class="w-world"></div><div class="w-grade"></div><div class="w-vig"></div>
      <div class="w-aud" id="wAud" aria-hidden="true">${audSvg()}</div>
      <div class="w-frame" aria-hidden="true"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></div>
      <div class="w-confetti"></div>
      <div class="w-topbar"><span class="w-live">LIVE</span><span class="w-title">ရှင်သန်ဉာဏ်စမ်း</span>
        <span class="w-ver">v14</span><span class="w-specchip" id="wSpecChip" style="display:none">ကြည့်ရှုနေသည်</span>
        <span class="w-pill" id="wWatching"></span><button class="w-pill w-btn" id="wMute">အသံ</button></div>
      <div class="w-question" id="wQuestion" style="display:none">
        <div class="w-qcat" id="wQCat"></div><div class="w-qtext" id="wQText"></div>
        <div class="w-qtimer"><i id="wQTimerFill"></i></div></div>
      <div class="w-status" id="wStatus"></div>
      <div class="w-answers" id="wAnswers" style="display:none">
        <button class="w-ans a" id="wAnsL"></button><button class="w-ans b" id="wAnsR"></button></div>
      <div class="w-guess" id="wGuess" style="display:none">
        <div class="w-gtitle">ကြည့်ရှုသူများ ခန့်မှန်းချက် <span id="wGuessTotal"></span></div>
        <div class="w-gbar"><i class="gl" id="wGuessBarL"></i><i class="gr" id="wGuessBarR"></i>
          <b class="glab" id="wGuessLabL"></b><b class="grlab" id="wGuessLabR"></b></div>
        <div class="w-gbtns"><button class="a" id="wGuessL">က မှန်မယ် ခန့်မှန်း</button>
          <button class="b" id="wGuessR">ခ မှန်မယ် ခန့်မှန်း</button></div></div>
      <div class="w-queuebar" id="wQueueBar" style="display:none">
        <span id="wQueueTxt"></span><button id="wQueueBtn">တန်းစီဝင်မယ်</button></div>
      <div class="w-reacts" id="wReacts" style="display:none">
        <button data-r="clap"><span>လက်ခုပ်</span><b>၀</b></button>
        <button data-r="heart"><span>အားပေး</span><b>၀</b></button>
        <button data-r="wow"><span>အံ့ဩ</span><b>၀</b></button>
        <button data-r="laugh"><span>ရယ်မော</span><b>၀</b></button></div>
      <div class="w-reveal" id="wReveal" style="display:none"></div>
      <div class="w-champ" id="wChamp" style="display:none"></div>
      <div class="w-lobbyui" id="wLobbyUI" style="display:none">
        <div class="w-lobbystatus" id="wLobbyStatus"></div>
        <button class="w-ready" id="wReady" style="display:none">အဆင်သင့်ဖြစ်ပြီ</button>
        <div class="w-lobbybtns"><button id="wWatch">ကြည့်သူအဖြစ် ကြည့်မယ်</button>
        <button id="wLeave">တန်းစီက ထွက်မယ်</button></div></div>
      <button class="w-chatbtn" id="wChatBtn" style="display:none">Chat · ခန့်မှန်း</button>
      <div class="w-drawer" id="wDrawer" style="display:none"></div>
      <button class="w-skip" id="wSkip" style="display:none">ကျော်မယ် ›</button>`;
    document.querySelector(".phone").appendChild(root);
    world = root.querySelector(".w-world");
    confEl = root.querySelector(".w-confetti");
    const cols = ["#fbbf24", "#fde68a", "#f472b6", "#38bdf8", "#22c55e", "#a78bfa", "#f87171", "#fff7d6"];
    for (let i = 0; i < 120; i++) {
      const c = document.createElement("i");
      c.className = "cf" + (i % 4);
      c.style.left = Math.random() * 100 + "%"; c.style.background = cols[i % 8];
      c.style.animationDuration = (2.4 + Math.random() * 2.4) + "s";
      c.style.animationDelay = (-Math.random() * 3.5) + "s"; confEl.appendChild(c);
    }
    const S = window.SQ_STAGE || {};
    /* LOBBY scene — demo coords */
    add(`<div class="w-backdrop"><img src="${S.lobby || ""}" alt=""></div>`, 500, 1750, 1900, 2400, .9, 3, "lobby");
    add(`<div class="w-ledwall">${ledSvg()}</div>`, 500, 700, 1080, 500, .88, 3, "lobby");
    add(`<div class="w-pillar l"></div>`, 36, 1450, 92, 1450, .94, 6, "lobby");
    add(`<div class="w-pillar r"></div>`, 964, 1450, 92, 1450, .94, 6, "lobby");
    add(`<div class="w-floorfg"></div>`, 500, 2050, 2400, 1300, .93, 5, "lobby");
    add(`<div class="w-reflect gold"></div>`, 500, 2060, 900, 420, .94, 5, "lobby");
    const scr = add(`<div class="w-lobbyscreen">${bulbsHtml(30, 49, 47)}<b>ရွှေဉာဏ်စမ်း</b><span>Live Show စတင်ရန် စောင့်ဆိုင်းနေပါသည်</span><span class="count" id="wLobbyCount">လူ ၀/၁၀</span></div>`, 500, 820, 760, 300, .86, 4, "lobby");
    countEl = scr.e.querySelector("#wLobbyCount");
    doorEl = add(`<div class="w-doorlight"></div>`, 905, 170, 150, 48, .87, 4, "lobby");
    add(`<div class="w-lobbytitle"><b>— ပြိုင်ပွဲဝင်များ —</b></div>`, 500, 1020, 700, 70, 1, 8, "lobby");
    /* STUDIO scene v13 — Yan reference layout (portrait):
       LED wall + ? sign top, host on round gold platform back-centre,
       contestants on raised white platform mid-screen, two huge floor
       zones (blue က / red ခ) filling the foreground bottom ~40%. */
    add(`<div class="w-backdrop studio"><img src="${S.studio || ""}" alt=""></div>`, 500, 640, 2000, 900, .88, 3, "studio");
    add(`<div class="w-ledwall">${ledSvg()}</div>`, 500, 560, 1120, 520, .89, 3, "studio");
    add(`<div class="w-pillar l"></div>`, 34, 1500, 96, 1500, .94, 6, "studio");
    add(`<div class="w-pillar r"></div>`, 966, 1500, 96, 1500, .94, 6, "studio");
    add(`<div class="w-signtext">${bulbsHtml(34, 48.5, 46)}<i>?</i><b>ရွှေဉာဏ်စမ်း</b><span>LIVE SHOW</span></div>`, 500, 438, 700, 330, .86, 4, "studio");
    add(`<div class="w-studiofloor"></div>`, 500, 1980, 2400, 1500, .93, 5, "studio");
    /* glossy floor reflections: mirrored light streaks under platforms/zones */
    add(`<div class="w-reflect gold"></div>`, 500, 1010, 620, 300, .95, 5, "studio");
    add(`<div class="w-reflect white"></div>`, 500, 1460, 940, 330, .96, 6, "studio");
    add(`<div class="w-reflect blue"></div>`, 252, 2110, 470, 300, .97, 6, "studio");
    add(`<div class="w-reflect red"></div>`, 748, 2110, 470, 300, .97, 6, "studio");
    add(`<div class="w-hostplat"></div>`, 500, 782, 310, 118, .97, 6, "studio");
    add(`<div class="w-platedge gold"></div>`, 500, 800, 330, 30, .98, 7, "studio");
    add(`<div class="w-whiteplat"></div>`, 500, 1225, 940, 440, .97, 7, "studio");
    add(`<div class="w-platedge"></div>`, 500, 1242, 920, 34, .98, 8, "studio");
    zoneA = add(`<div class="w-zone a"><span class="w-zarrow"></span><b>က</b></div>`, 252, 1870, 476, 640, .98, 8, "studio");
    zoneB = add(`<div class="w-zone b"><span class="w-zarrow"></span><b>ခ</b></div>`, 748, 1870, 476, 640, .98, 8, "studio");
    platSpots.forEach((sp, i) => add(`<div class="w-spot" style="animation-delay:${(i % 5) * .32}s"></div>`, sp.x, sp.y + 14, 150, 44, .98, 9, "studio"));
    [0, 1].forEach(side => { for (let i = 0; i < 10; i++) {
      const zs = zoneSpot(side, i, 10);
      add(`<div class="w-zspot ${side ? "b" : "a"}" style="animation-delay:${((i + side * 3) % 6) * .3}s"></div>`, zs.x, zs.y + 12, 96, 36, .99, 9, "studio");
    }});
    sigA = add(`<div class="w-signal" style="display:none"></div>`, 64, 1500, 26, 290, 1, 7, "studio");
    sigB = add(`<div class="w-signal" style="display:none"></div>`, 936, 1500, 26, 290, 1, 7, "studio");
    beams = [[300, 14], [455, 5], [545, -5], [700, -14]].map(([x, r], i) =>
      add(`<div class="w-beam" style="--r:${r}deg;animation-delay:${i * 1.7}s"></div>`, x, 900, 220, 900, .92, 13, "studio"));
    [[260, 16], [500, 0], [740, -16]].forEach(([x, r], i) =>
      add(`<div class="w-beam" style="--r:${r}deg;animation-delay:${i * 2.1}s;opacity:.4"></div>`, x, 1050, 240, 1050, .92, 13, "lobby"));
    hostEl = add(`<div class="w-host"><div class="w-glowpool"></div><div class="w-shadow"></div><div class="w-bubble"></div><img alt=""></div>`, 500, 748, 232, 330, 1, 30, "studio");
    bubbleEl = hostEl.e.querySelector(".w-bubble");
    add(`<div class="w-fog"></div>`, 500, 1250, 1400, 130, 1.15, 40, "studio");
    root.querySelector("#wChatBtn").onclick = () => {
      const d = root.querySelector("#wDrawer");
      d.style.display = d.style.display === "none" ? "block" : "none";
    };
    if (!rafId) rafId = requestAnimationFrame(frame);
  }
  function setCam(to, dur) {
    if (Math.abs(to.fx - camTo.fx) < 1 && Math.abs(to.fy - camTo.fy) < 1 && Math.abs(to.zoom - camTo.zoom) < .01) return;
    camFrom = { ...cam }; camTo = { ...to }; camStart = performance.now();
    camTo.dur = dur || 1400;
  }
  function render() {
    if (!root) return;
    const vw = root.clientWidth, vh = root.clientHeight, base = vw / 1000, cx = vw / 2;
    /* Stage fills the space between the 44px top bar and the lower-third
       (question + 56px answers + one status line): centre the world there.
       Short/wide phones (360x640) zoom out so nothing falls under the
       question card; tall phones keep design proportions. */
    const ratio = vh / vw;
    const cy = vh / 2 - (scene === "lobby" ? 63 : 70);
    let zoom = cam.zoom * Math.max(scene === "lobby" ? .87 : .8, Math.min(1.02, ratio / 2.16));
    if (fitW) zoom = Math.min(zoom, (vw - 16) / ((scene === "lobby" ? 946 : 980) * base));
    const fy = cam.fy + (scene === "studio" ? Math.max(-20, Math.min(80, (2.16 - ratio) * 180)) : 0);
    for (const o of els) {
      if (o.scene !== scene) { o.e.style.display = "none"; continue; }
      o.e.style.display = "";
      const s = base * zoom * o.z;
      const sx = cx + (o.x - cam.fx) * s, sy = cy + (o.y - fy) * s;
      o.e.style.transform = `translate3d(${(sx - o.w * s / 2).toFixed(1)}px,${(sy - o.h * s).toFixed(1)}px,0) scale(${s.toFixed(4)})`;
    }
  }
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (!root || root.style.display === "none") return;
    const k = ease(Math.max(0, Math.min(1, (now - camStart) / (camTo.dur || 1400))));
    cam.fx = camFrom.fx + (camTo.fx - camFrom.fx) * k;
    cam.fy = camFrom.fy + (camTo.fy - camFrom.fy) * k;
    cam.zoom = camFrom.zoom + (camTo.zoom - camFrom.zoom) * k;
    if (preview) previewTick(now);
    if (specMode && scene === "studio") directorTick(now);
    for (const id in actors) {
      const o = actors[id];
      const wk = ease(Math.min(1, Math.max(0, (now - o.walkStart) / 900)));
      o.x = o.fx + (o.tx - o.fx) * wk;
      o.y = o.fy + (o.ty - o.fy) * wk - Math.abs(Math.sin(wk * Math.PI * 6)) * (wk > 0 && wk < 1 ? 7 : 0);
    }
    render();
  }
  /* white-platform spots: back row 5 (smaller), front row 5 (larger) */
  const platSpots = [
    { x: 150, y: 1052, w: 218, h: 328 }, { x: 325, y: 1042, w: 218, h: 328 },
    { x: 500, y: 1036, w: 218, h: 328 }, { x: 675, y: 1042, w: 218, h: 328 },
    { x: 850, y: 1052, w: 218, h: 328 },
    { x: 150, y: 1188, w: 242, h: 364 }, { x: 325, y: 1198, w: 242, h: 364 },
    { x: 500, y: 1204, w: 242, h: 364 }, { x: 675, y: 1198, w: 242, h: 364 },
    { x: 850, y: 1188, w: 242, h: 364 }];
  const carpetSpots = platSpots;
  const zoneSizes = [[196, 294], [214, 322], [232, 348]];
  /* zone spot circles: 3-4-3 grid inside each foreground zone */
  function zoneSpot(side, idx, total) {
    const rows = [[-126, 0, 126], [-156, -52, 52, 156], [-126, 0, 126]];
    let i = idx, row = 0;
    while (row < 2 && i >= rows[row].length) { i -= rows[row].length; row++; }
    const cx = side === 0 ? 252 : 748;
    return { x: cx + rows[row][i], y: 1418 + row * 172, row };
  }
  function setSize(o, w, h) {
    if (o.w === w && o.h === h) return;
    o.w = w; o.h = h; o.e.style.width = w + "px"; o.e.style.height = h + "px";
  }
  function ensureActor(p, helpers, idx) {
    if (actors[p.id]) return actors[p.id];
    const sp = carpetSpots[(idx || 0) % carpetSpots.length];
    const o = add(`<div class="w-char"><div class="w-glowpool"></div><div class="w-shadow"></div>
      <img src="${helpers.charImg(p.char)}" alt="" data-motion="${esc(p.char || "taikpon")}:idle">
      <span class="w-plate">${esc(p.name)}${p.bot ? '<i class="bot-tag">BOT</i>' : ""}</span></div>`,
      sp.x, sp.y, sp.w, sp.h, 1, 26, "studio");
    o.char = p.char; actors[p.id] = o;
    if (window.SQMotion) SQMotion.syncContainer(o.e);
    return o;
  }
  function moveTo(o, x, y) {
    if (Math.abs(o.tx - x) < 2 && Math.abs(o.ty - y) < 2) return;
    o.fx = o.x; o.fy = o.y; o.tx = x; o.ty = y; o.walkStart = performance.now();
  }
  function setSeq(o, charId, seq) {
    const img = o.e.querySelector("img");
    if (!img || img.dataset.seq === seq) return;
    img.dataset.seq = seq;
    if (window.SQMotion && SQMotion.available(charId)) {
      if (!SQMotion.mount(img, charId, seq, { then: seq === "celebrate" ? "idle" : null }))
        SQMotion.setSeq(img, seq, { then: seq === "celebrate" ? "idle" : null });
    }
  }
  const CAMS = {
    lobby: { fx: 500, fy: 760, zoom: 1.0 },
    wide: { fx: 500, fy: 805, zoom: 1.0 },
    host: { fx: 500, fy: 640, zoom: 1.55 },
    arena: { fx: 500, fy: 805, zoom: 1.0 },
    reveal: { fx: 500, fy: 805, zoom: 1.0 },
    champ: { fx: 500, fy: 760, zoom: 1.18 }
  };
  function update(V, helpers) {
    build();
    const inLobby = ["idle", "ready", "lobby"].includes(V.phase) && !preview;
    scene = inLobby ? "lobby" : "studio";
    fitW = inLobby || V.phase === "question" || V.phase === "reveal";
    root.style.display = "block";
    /* v14 spectator (watch-only) view: pure spectators, queued viewers and
       eliminated players all get the TV broadcast frame — guess instead of
       answer buttons, auto camera shots, floating reactions, queue CTA. */
    specMode = !inLobby && !preview && (helpers.isSpectator ? helpers.isSpectator() : V.role !== "player");
    if (V.phase !== curPhase) { curPhase = V.phase; camShot = -1; }
    root.classList.toggle("spec", specMode);
    root.classList.toggle("studio", !inLobby);
    const mm = helpers.mm;
    root.querySelector("#wWatching").textContent = "ကြည့်သူ " + helpers.mmNum(V.watching);
    /* lobby cards — demo 3-col lineup, 10 players = 5x2 compact */
    const key = V.phase + "|" + V.players.map(p => p.id + p.char + (p.ready ? 1 : 0)).join(",") +
      "|" + V.round + "|" + JSON.stringify(V.positions) + "|" + (V.reveal ? V.reveal.correct : "-") +
      "|" + (V.champion ? V.champion.winnerId : "-") + "|" + (V.regroup ? "R" : "");
    if (inLobby) {
      setCam(V.players.length > 6 ? CAMS.lobby : { ...CAMS.lobby, zoom: .92 });
      if (countEl) countEl.textContent = V.players.length >= 10 ? "လူ ၁၀/၁၀ ပြည့်ပြီ" : "လူ " + mm(V.players.length) + "/၁၀";
      doorEl.e.querySelector(".w-doorlight").classList.toggle("on", V.players.length >= 10 || V.phase === "lobby");
      if (key !== lastKey || Object.keys(cards).length !== V.players.length) {
        for (const id in cards) { cards[id].e.remove(); els.splice(els.indexOf(cards[id]), 1); }
        cards = {};
        const n = Math.max(V.players.length, 6), cols = n > 6 ? 5 : 3;
        V.players.forEach((p, i) => {
          const col = i % cols, row = Math.floor(i / cols);
          const w = cols === 5 ? 182 : 275, h = cols === 5 ? 240 : 295;
          const x = cols === 5 ? [118, 309, 500, 691, 882][col] : [195, 500, 805][col];
          const y = row ? (cols === 5 ? 1520 : 1600) : (cols === 5 ? 1280 : 1300);
          cards[p.id] = add(`<div class="w-card"><div class="ph"><img src="${helpers.charImg(p.char)}" alt=""></div>
            <div class="no">${mm(i + 1)}</div><div class="nm">${esc(p.name)}${p.bot ? '<i class="bot-tag">BOT</i>' : ""}</div>
            <div class="st">${p.ready || V.phase === "lobby" ? "✓ အသင့်" : "စောင့်နေသည်"}</div></div>`,
            x, y, w, h, 1, 10 + i, "lobby");
        });
      }
    } else if (!preview) {
      /* studio actors */
      const bySide = { "-1": [], "0": [], "1": [] };
      V.players.forEach(p => bySide[V.positions[p.id] == null ? "-1" : String(V.positions[p.id])].push(p));
      V.players.forEach((p, i) => {
        const o = ensureActor(p, helpers, i);
        o.e.style.zIndex = 26 + (i >= 5 ? 6 : 0) + i;
        const side = V.positions[p.id], out = p.eliminated || !p.alive;
        let target;
        if (V.phase === "champion" && V.champion) {
          target = p.id === V.champion.winnerId ? { x: 500, y: 1204 }
            : out ? { x: -170, y: 1500 } : carpetSpots[i % carpetSpots.length];
          o.e.style.zIndex = p.id === V.champion.winnerId ? 34 : 26 + i;
          if (p.id === V.champion.winnerId) setSize(o, 268, 402);
          else { const sp = carpetSpots[i % carpetSpots.length]; setSize(o, sp.w, sp.h); }
        } else if (V.regroup && V.phase === "reveal" && V.reveal && !V.reveal.revive) {
          const alive = V.players.filter(x => x.alive && !x.eliminated);
          target = out ? { x: side === 0 ? -170 : 1170, y: 1500 } : carpetSpots[alive.indexOf(p) % carpetSpots.length];
          if (!out) { const sp = carpetSpots[alive.indexOf(p) % carpetSpots.length]; setSize(o, sp.w, sp.h); }
        } else if (side == null) {
          target = carpetSpots[i % carpetSpots.length];
          setSize(o, target.w, target.h);
        } else {
          target = zoneSpot(side, bySide[String(side)].indexOf(p), bySide[String(side)].length);
          const zs = zoneSizes[Math.min(target.row, 2)]; setSize(o, zs[0], zs[1]);
        }
        moveTo(o, target.x, target.y);
        const seq = out ? "think"
          : V.phase === "champion" && p.id === (V.champion || {}).winnerId ? "celebrate"
          : V.phase === "reveal" && V.reveal && !V.reveal.revive && side === V.reveal.correct ? "celebrate"
          : V.phase === "question" ? "think" : "idle";
        setSeq(o, p.char || "taikpon", seq);
        o.e.style.filter = out && V.phase !== "question" ? "grayscale(.85) brightness(.55)" : "";
        o.e.style.opacity = "1";
      });
      for (const id in actors) if (!V.players.find(p => p.id === id)) {
        actors[id].e.remove(); els.splice(els.indexOf(actors[id]), 1); delete actors[id];
      }
      const revealed = !!(V.reveal && V.phase === "reveal" && !V.reveal.revive);
      zoneA.e.firstElementChild.className = "w-zone a" + (revealed ? (V.reveal.correct === 0 ? " win" : " lose") : "");
      zoneB.e.firstElementChild.className = "w-zone b" + (revealed ? (V.reveal.correct === 1 ? " win" : " lose") : "");
      zoneA.e.style.opacity = zoneB.e.style.opacity = "1";
      beams.forEach(b => b.e.style.opacity = ".5");
      confEl.style.opacity = V.phase === "champion" ? "1" : "0";
      /* spectators: the auto camera director (frame tick) owns the shot
         during question/reveal; players keep the fixed arena camera */
      if (!(specMode && (V.phase === "question" || V.phase === "reveal")))
        setCam(V.phase === "champion" ? CAMS.champ : V.phase === "reveal" ? CAMS.reveal
          : V.phase === "question" ? CAMS.arena : CAMS.wide);
      const pose = V.phase === "reveal" || V.phase === "champion" ? "celebrate" : "talk";
      setSeq(hostEl, "host", pose);
      const himg = hostEl.e.querySelector("img");
      if (himg && !himg.getAttribute("src") && !(window.SQMotion && SQMotion.available("host")))
        himg.src = (window.SQ_IMG || {})["host-talk"] || "";
      const bub = V.phase === "reveal" && V.reveal ? (V.reveal.revive ? "အားလုံး မှားသွားပါတယ်!" : (V.reveal.correct === 0 ? "က" : "ခ") + " ဘက် အမှန်ပါ!")
        : V.phase === "champion" ? "ချန်ပီယံ ဖြစ်ပါပြီ!" : "";
      bubbleEl.textContent = bub; bubbleEl.style.opacity = bub ? "1" : "0";
    }
    lastKey = key;
    /* overlays */
    const q = V.question, showQ = !inLobby && q && V.phase !== "champion" &&
      !(V.reveal && V.phase === "reveal");
    root.querySelector("#wQuestion").style.display = showQ ? "block" : "none";
    if (showQ) {
      root.querySelector("#wQCat").textContent = helpers.qCat(q);
      root.querySelector("#wQText").textContent = q.q;
    }
    const ans = root.querySelector("#wAnswers");
    ans.style.display = !inLobby && !specMode && q && V.phase !== "champion" ? "flex" : "none";
    if (q) {
      const L = root.querySelector("#wAnsL"), R = root.querySelector("#wAnsR");
      L.textContent = "က · " + q.choices[0]; R.textContent = "ခ · " + q.choices[1];
      const can = V.phase === "question" && helpers.iAmAlive();
      L.disabled = R.disabled = !can;
      L.classList.toggle("sel", V.myChoice === 0); R.classList.toggle("sel", V.myChoice === 1);
      L.onclick = () => helpers.choose(0); R.onclick = () => helpers.choose(1);
    }
    /* ---- v14 spectator broadcast overlays ---- */
    root.querySelector("#wSpecChip").style.display = specMode ? "block" : "none";
    const guessEl = root.querySelector("#wGuess");
    const showGuess = specMode && q && V.phase !== "champion";
    guessEl.style.display = showGuess ? "block" : "none";
    if (showGuess && helpers.guessState) {
      const g = helpers.guessState();
      root.querySelector("#wGuessBarL").style.width = g.pctLeft + "%";
      root.querySelector("#wGuessBarR").style.width = g.pctRight + "%";
      root.querySelector("#wGuessLabL").textContent = "က · " + mm(g.pctLeft) + "%";
      root.querySelector("#wGuessLabR").textContent = "ခ · " + mm(g.pctRight) + "%";
      root.querySelector("#wGuessTotal").textContent = g.total ? "(ခန့်မှန်းသူ " + helpers.mmNum(g.total) + " ယောက်)" : "";
      const gl = root.querySelector("#wGuessL"), gr = root.querySelector("#wGuessR");
      gl.disabled = gr.disabled = !g.canGuess;
      gl.classList.toggle("sel", g.myGuess === 0); gr.classList.toggle("sel", g.myGuess === 1);
      gl.onclick = () => helpers.guess && helpers.guess(0);
      gr.onclick = () => helpers.guess && helpers.guess(1);
    }
    const qb = root.querySelector("#wQueueBar");
    qb.style.display = specMode && V.phase !== "champion" ? "flex" : "none";
    if (specMode && helpers.queueInfo) {
      const qi = helpers.queueInfo(), elim = helpers.eliminated && helpers.eliminated();
      root.querySelector("#wQueueTxt").textContent = elim
        ? "ထွက်ပြီးပါပြီ — ကြည့်သူအဖြစ် ဆက်ကြည့်ပါ"
        : qi.role === "queue" && qi.pos
          ? "တန်းစီနေပါတယ် · အဆင့် " + mm(qi.pos) + " / " + mm(qi.len || qi.pos)
          : "နောက်ပွဲမှာ ကိုယ်တိုင် ဝင်ကစားနိုင်ပါတယ်";
      const qbtn = root.querySelector("#wQueueBtn");
      qbtn.textContent = elim ? "နောက်ပွဲ တန်းစီမယ်" : "တန်းစီဝင်မယ်";
      qbtn.style.display = qi.role === "queue" && !elim ? "none" : "block";
      qbtn.onclick = () => helpers.joinQueue && helpers.joinQueue();
    }
    const reactsEl = root.querySelector("#wReacts");
    reactsEl.style.display = specMode ? "flex" : "none";
    if (specMode && helpers.reactions) {
      const rc = helpers.reactions();
      reactsEl.querySelectorAll("button").forEach(b => {
        b.querySelector("b").textContent = helpers.mmNum(rc[b.dataset.r] || 0);
        b.onclick = () => {
          if (helpers.react) helpers.react(b.dataset.r);
          const f = document.createElement("i");
          f.className = "w-float"; f.textContent = b.querySelector("span").textContent;
          b.appendChild(f); setTimeout(() => f.remove(), 1600);
        };
      });
    }
    root.querySelector("#wStatus").textContent = preview || inLobby ? "" : helpers.statusLine();
    root.querySelector("#wLobbyUI").style.display = inLobby ? "block" : "none";
    if (inLobby) {
      root.querySelector("#wLobbyStatus").textContent = helpers.statusLine();
      const rb = root.querySelector("#wReady");
      rb.style.display = helpers.showReady() ? "block" : "none";
      rb.onclick = helpers.ready;
      root.querySelector("#wWatch").textContent = V.role === "spectator" ? "ကစားသူအဖြစ် တန်းစီမယ်" : "ကြည့်သူအဖြစ် ကြည့်မယ်";
      root.querySelector("#wWatch").onclick = helpers.watch;
      root.querySelector("#wLeave").style.display = V.role === "spectator" ? "none" : "block";
      root.querySelector("#wLeave").onclick = helpers.leave;
    }
    const rv = root.querySelector("#wReveal");
    if (V.reveal && V.phase === "reveal") {
      rv.style.display = "block";
      rv.innerHTML = helpers.revealHtml();
    } else rv.style.display = "none";
    const ch = root.querySelector("#wChamp");
    if (V.phase === "champion" && V.champion) {
      ch.style.display = "block";
      ch.innerHTML = helpers.champHtml();
      const again = ch.querySelector("#wAgain"); if (again) again.onclick = helpers.again;
      const home = ch.querySelector("#wHome"); if (home) home.onclick = helpers.home;
    } else ch.style.display = "none";
    const chatBtn = root.querySelector("#wChatBtn");
    chatBtn.style.display = inLobby || preview ? "none" : "block";
    chatBtn.textContent = specMode
      ? "Chat" + (helpers.chatCount && helpers.chatCount() ? " · " + mm(helpers.chatCount()) : "")
      : "Chat · ခန့်မှန်း";
    const drawer = root.querySelector("#wDrawer");
    if (drawer.style.display !== "none") helpers.fillDrawer(drawer);
    root.querySelector("#wMute").onclick = helpers.mute;
    root.querySelector("#wMute").textContent = helpers.muted() ? "အသံ ပိတ်" : "အသံ ဖွင့်";
    render();
  }
  /* v14 spectator auto camera: TV director cycles wide -> host close ->
     contestant pan -> wide during question/reveal (world camera only) */
  const SHOTS = [
    { cam: { fx: 500, fy: 805, zoom: 1.0 }, dur: 4200, move: 1500 },
    { cam: { fx: 500, fy: 640, zoom: 1.55 }, dur: 3600, move: 1600 },
    { cam: { fx: 350, fy: 930, zoom: 1.24 }, dur: 5200, move: 1500,
      panTo: { fx: 650, fy: 930, zoom: 1.24 } },
    { cam: { fx: 500, fy: 805, zoom: 1.0 }, dur: 4200, move: 1600 }];
  function directorTick(now) {
    if (curPhase !== "question" && curPhase !== "reveal") return;
    if (camShot >= 0 && now - camShotAt < SHOTS[camShot].dur) return;
    camShot = (camShot + 1) % SHOTS.length;
    camShotAt = now;
    const sh = SHOTS[camShot];
    setCam(sh.cam, sh.move);
    if (sh.panTo) setTimeout(() => { if (specMode && SHOTS[camShot] === sh) setCam(sh.panTo, sh.dur - sh.move); }, sh.move);
  }
  /* preview: demo shot sequence wide -> host dolly -> pull-back */
  function playPreview(players, helpers, done) {
    build(); scene = "studio"; fitW = false; root.style.display = "block";
    root.querySelector("#wSkip").style.display = "block";
    players.forEach((p, i) => {
      const o = ensureActor(p, helpers, i), sp = carpetSpots[i % carpetSpots.length];
      setSize(o, sp.w, sp.h);
      o.x = o.tx = o.fx = sp.x; o.y = o.ty = o.fy = sp.y; o.e.style.opacity = "1"; o.e.style.filter = "";
      setSeq(o, p.char || "taikpon", "idle");
    });
    zoneA.e.style.opacity = zoneB.e.style.opacity = "1";
    const shots = [
      { cam: CAMS.wide, pose: "idle", bub: "", dur: 1800 },
      { cam: CAMS.host, pose: "wave", bub: "မင်္ဂလာပါ ရှင်!", dur: 2200, spot: 1 },
      { cam: { fx: 500, fy: 805, zoom: 1.0 }, pose: "talk", bub: "ပြိုင်ပွဲဝင်များ အသင့်ပါ!", dur: 2000 }];
    preview = { shots, i: -1, start: performance.now(), done, helpers };
    root.querySelector("#wSkip").onclick = () => endPreview();
    nextShot();
  }
  function nextShot() {
    if (!preview) return;
    preview.i++;
    if (preview.i >= preview.shots.length) { endPreview(); return; }
    const sh = preview.shots[preview.i];
    preview.start = performance.now();
    setCam(sh.cam, sh.dur * .72);
    setSeq(hostEl, "host", sh.pose);
    const himg = hostEl.e.querySelector("img");
    if (himg && !himg.getAttribute("src") && !(window.SQMotion && SQMotion.available("host")) && preview.helpers)
      himg.src = (window.SQ_IMG || {})["host-talk"] || "";
    bubbleEl.textContent = sh.bub; bubbleEl.style.opacity = sh.bub ? "1" : "0";
    beams.forEach((b, j) => b.e.style.opacity = sh.spot ? (j === 1 || j === 2 ? "1" : ".1") : ".5");
  }
  function previewTick(now) {
    if (now - preview.start >= preview.shots[preview.i].dur) nextShot();
  }
  function endPreview() {
    if (!preview) return;
    const d = preview.done; preview = null;
    root.querySelector("#wSkip").style.display = "none";
    if (d) d();
  }
  function hide() {
    if (root) { root.style.display = "none"; root.classList.remove("spec", "studio"); }
    preview = null; specMode = false; camShot = -1;
  }
  function setTimer(frac) {
    if (!root) return;
    const f = root.querySelector("#wQTimerFill");
    if (f) f.style.transform = `scaleX(${Math.max(0, Math.min(1, frac))})`;
  }
  window.SQWorld = { update, playPreview, hide, setTimer, build };
})();
