"use strict";
/* ShweQuiz live renderer v15 — FIXED PORTRAIT STAGE.
 *
 * The v10-v14 world-camera projection is abandoned for live screens: on tall
 * phones it sliced the backdrop into rectangles and scattered actors/cards.
 * This renderer uses one full-viewport stage and percentage slots only.
 * Preview/spectator camera feel is a transform on the WHOLE scene container;
 * no element is ever projected individually.
 */
(function () {
  const esc = s => String(s == null ? "" : s)
    .replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  let root = null, sceneEl = null, studioEl = null, lobbyEl = null;
  let bgEl = null, hostEl = null, bubbleEl = null, actorsEl = null;
  let zoneEls = [], confEl = null;
  let actors = new Map(), preview = null, previewTimers = [];
  let specTimer = null, specShot = 0, lastLobbyKey = "", currentScene = "", lastQKey = "", lastPhase = "";

  /* Fixed percentage slots. x/y are the actor's feet; w is % of stage width. */
  const PLATFORM_SPOTS = [
    { x: 11, y: 49.2, w: 17.5 }, { x: 30, y: 48.7, w: 17.5 },
    { x: 50, y: 48.4, w: 17.5 }, { x: 70, y: 48.7, w: 17.5 },
    { x: 89, y: 49.2, w: 17.5 },
    { x: 11, y: 57.6, w: 19 }, { x: 30, y: 58.1, w: 19 },
    { x: 50, y: 58.4, w: 19 }, { x: 70, y: 58.1, w: 19 },
    { x: 89, y: 57.6, w: 19 }
  ];
  /* 3-4-3 spot circles inside each foreground zone, as in Yan's reference. */
  const ZONE_ROWS = [
    { y: 66.2, xs: [10.5, 25, 39.5] },
    { y: 74.2, xs: [7.5, 19, 31, 43] },
    { y: 82.2, xs: [10.5, 25, 39.5] }
  ];
  function zoneSpot(side, idx) {
    let i = Math.max(0, Math.min(9, idx)), row = 0;
    while (row < 2 && i >= ZONE_ROWS[row].xs.length) {
      i -= ZONE_ROWS[row].xs.length; row++;
    }
    const x = ZONE_ROWS[row].xs[i];
    return { x: side === 0 ? x : 100 - x, y: ZONE_ROWS[row].y, w: 14.5, row };
  }

  function zoneHtml(side) {
    let spots = "";
    for (let i = 0; i < 10; i++) {
      const s = zoneSpot(side, i);
      /* spot position relative to its zone half */
      const lx = side === 0 ? (s.x - 1.5) / 47.5 * 100 : (s.x - 51) / 47.5 * 100;
      const ty = (s.y - 59.5) / 28.5 * 100;
      spots += `<i class="fx-zspot" style="left:${lx.toFixed(1)}%;top:${ty.toFixed(1)}%"></i>`;
    }
    return `<div class="fx-zone ${side ? "b" : "a"}" data-side="${side}">
      <span class="fx-zarrow" aria-hidden="true"></span>${spots}
      <b class="fx-zletter">${side ? "ခ" : "က"}</b></div>`;
  }
  function platformSpotsHtml() {
    return PLATFORM_SPOTS.map(s =>
      `<i class="fx-pspot" style="left:${s.x}%;top:${(s.y + .7).toFixed(1)}%"></i>`).join("");
  }
  function audienceHtml() {
    let s = "";
    for (let i = 0; i < 11; i++) {
      const x = 14 + i * 40, y = 34 + (i % 3) * 7, r = 15 + (i % 4) * 2;
      s += `<circle cx="${x}" cy="${y}" r="${r}"/><ellipse cx="${x}" cy="${y + 38}" rx="${r + 13}" ry="26"/>`;
      if (i % 3 === 1) s += `<rect class="ph" x="${x + r - 2}" y="${y - 26}" width="7" height="13" rx="2"/>`;
    }
    return `<svg viewBox="0 0 430 84" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
  }

  function build() {
    if (root) return root;
    root = document.createElement("div");
    root.id = "sqFixed";
    root.style.display = "none";
    root.innerHTML = `
      <div class="fx-scene" id="fxScene">
        <img class="fx-bg" id="fxBg" alt="">
        <div class="fx-shade"></div>

        <div class="fx-lobby" id="fxLobby">
          <div class="fx-doorlight" id="fxDoorLight"></div>
          <div class="fx-lobbyscreen">
            <b>ရွှေဉာဏ်စမ်း</b>
            <span>Live Show စတင်ရန် စောင့်ဆိုင်းနေပါသည်</span>
            <span class="count" id="fxLobbyCount">လူ ၀/၁၀</span>
            <span class="fx-lobbycd" id="fxLobbyCd" style="display:none"></span>
          </div>
          <div class="fx-lobbytitle">— ပြိုင်ပွဲဝင်များ —</div>
          <div class="fx-cards" id="fxCards"></div>
        </div>

        <div class="fx-studio" id="fxStudio">
          <div class="fx-sign"><i>?</i><b>ရွှေဉာဏ်စမ်း</b><span>LIVE SHOW</span></div>
          <div class="fx-beam l"></div><div class="fx-beam c"></div><div class="fx-beam r"></div>
          <div class="fx-rays" aria-hidden="true"></div>
          <div class="fx-sparkles" aria-hidden="true">${"<i></i>".repeat(26)}</div>
          <div class="fx-flash" id="fxFlash" aria-hidden="true"></div>
          <div class="fx-hostplat"></div>
          <div class="fx-host" id="fxHost">
            <div class="fx-bubble" id="fxBubble"></div>
            <img alt="" data-motion="host:talk">
          </div>
          <div class="fx-whiteplat"></div>
          ${platformSpotsHtml()}
          ${zoneHtml(0)}${zoneHtml(1)}
          <div class="fx-actors" id="fxActors"></div>
          <div class="fx-audience">${audienceHtml()}</div>
        </div>
      </div>

      <div class="fx-confetti" id="fxConfetti" aria-hidden="true"></div>
      <div class="fx-frame" aria-hidden="true"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></div>

      <div class="fx-topbar">
        <span class="fx-live">LIVE</span><span class="fx-title">ရှင်သန်ဉာဏ်စမ်း</span>
        <span class="fx-ver">v16</span>
        <span class="fx-specchip" id="fxSpecChip" style="display:none">ကြည့်ရှုနေသည်</span>
        <span class="fx-pill" id="fxWatching"></span>
        <button class="fx-pill fx-btn" id="fxMute" type="button">အသံ</button>
      </div>

      <div class="fx-question" id="fxQuestion" style="display:none">
        <div class="fx-qcat" id="fxQCat"></div>
        <div class="fx-qtext" id="fxQText"></div>
        <div class="fx-qtimer"><i id="fxQTimerFill"></i></div>
      </div>
      <div class="fx-status" id="fxStatus"></div>

      <div class="fx-answers" id="fxAnswers" style="display:none">
        <button class="fx-ans a" id="fxAnsL" type="button"></button>
        <button class="fx-ans b" id="fxAnsR" type="button"></button>
      </div>

      <div class="fx-guess" id="fxGuess" style="display:none">
        <div class="fx-gtitle">ကြည့်ရှုသူများ ခန့်မှန်းချက် <span id="fxGuessTotal"></span></div>
        <div class="fx-gbar"><i class="gl" id="fxGuessBarL"></i><i class="gr" id="fxGuessBarR"></i>
          <b class="glab" id="fxGuessLabL"></b><b class="grlab" id="fxGuessLabR"></b></div>
        <div class="fx-gbtns">
          <button class="a" id="fxGuessL" type="button">က မှန်မယ် ခန့်မှန်း</button>
          <button class="b" id="fxGuessR" type="button">ခ မှန်မယ် ခန့်မှန်း</button>
        </div>
      </div>
      <div class="fx-queuebar" id="fxQueueBar" style="display:none">
        <span id="fxQueueTxt"></span><button id="fxQueueBtn" type="button">တန်းစီဝင်မယ်</button>
      </div>
      <div class="fx-reacts" id="fxReacts" style="display:none">
        <button data-r="clap" type="button"><span>လက်ခုပ်</span><b>၀</b></button>
        <button data-r="heart" type="button"><span>အားပေး</span><b>၀</b></button>
        <button data-r="wow" type="button"><span>အံ့ဩ</span><b>၀</b></button>
        <button data-r="laugh" type="button"><span>ရယ်မော</span><b>၀</b></button>
      </div>

      <div class="fx-reveal" id="fxReveal" style="display:none"></div>
      <div class="fx-champ" id="fxChamp" style="display:none"></div>

      <div class="fx-lobbyui" id="fxLobbyUI" style="display:none">
        <div class="fx-lobbystatus" id="fxLobbyStatus"></div>
        <button class="fx-ready" id="fxReady" type="button" style="display:none">အဆင်သင့်ဖြစ်ပြီ</button>
        <div class="fx-lobbybtns">
          <button id="fxWatch" type="button">ကြည့်သူအဖြစ် ကြည့်မယ်</button>
          <button id="fxLeave" type="button">တန်းစီက ထွက်မယ်</button>
        </div>
      </div>

      <button class="fx-chatbtn" id="fxChatBtn" type="button" style="display:none">Chat</button>
      <div class="fx-drawer" id="fxDrawer" style="display:none"></div>
      <button class="fx-skip" id="fxSkip" type="button" style="display:none">ကျော်မယ် ›</button>`;

    document.querySelector(".phone").appendChild(root);
    sceneEl = root.querySelector("#fxScene");
    studioEl = root.querySelector("#fxStudio");
    lobbyEl = root.querySelector("#fxLobby");
    bgEl = root.querySelector("#fxBg");
    hostEl = root.querySelector("#fxHost");
    bubbleEl = root.querySelector("#fxBubble");
    actorsEl = root.querySelector("#fxActors");
    zoneEls = Array.from(root.querySelectorAll(".fx-zone"));
    confEl = root.querySelector("#fxConfetti");

    const cols = ["#fbbf24", "#fde68a", "#f472b6", "#38bdf8", "#22c55e", "#a78bfa", "#f87171", "#fff7d6"];
    for (let i = 0; i < 90; i++) {
      const c = document.createElement("i");
      c.className = "cf" + (i % 4);
      c.style.left = Math.random() * 100 + "%";
      c.style.background = cols[i % cols.length];
      c.style.animationDuration = (2.4 + Math.random() * 2.4) + "s";
      c.style.animationDelay = (-Math.random() * 3.5) + "s";
      confEl.appendChild(c);
    }
    root.querySelector("#fxChatBtn").onclick = () => {
      const d = root.querySelector("#fxDrawer");
      d.style.display = d.style.display === "none" ? "block" : "none";
    };
    return root;
  }

  const q = s => root.querySelector(s);

  function setScene(name) {
    if (currentScene === name) return;
    currentScene = name;
    lobbyEl.style.display = name === "lobby" ? "block" : "none";
    studioEl.style.display = name === "studio" ? "block" : "none";
    const S = window.SQ_STAGE || {};
    const src = name === "lobby" ? S.lobby : S.studio;
    if (src && bgEl.getAttribute("src") !== src) bgEl.src = src;
    root.classList.toggle("is-lobby", name === "lobby");
    root.classList.toggle("is-studio", name === "studio");
  }

  function setSeq(el, charId, seq) {
    const img = el.querySelector("img");
    if (!img) return;
    if (!img.getAttribute("src")) {
      const still = (window.SQ_IMG || {})[charId === "host" ? "host-talk" : "char-" + charId];
      if (still) img.src = still;
    }
    if (img.dataset.seq === seq) return;
    img.dataset.seq = seq;
    img.dataset.motion = charId + ":" + seq;
    if (window.SQMotion && SQMotion.available(charId)) {
      if (!SQMotion.mount(img, charId, seq, { then: seq === "celebrate" ? "idle" : null }))
        SQMotion.setSeq(img, seq, { then: seq === "celebrate" ? "idle" : null });
    }
  }

  function ensureActor(p, helpers, idx) {
    let o = actors.get(p.id);
    if (!o) {
      const el = document.createElement("div");
      el.className = "fx-actor";
      el.innerHTML = `<i class="fx-shadow"></i><img alt=""><span class="fx-plate"></span>`;
      actorsEl.appendChild(el);
      o = { el, char: null, seq: "" };
      actors.set(p.id, o);
      const sp = PLATFORM_SPOTS[idx % PLATFORM_SPOTS.length];
      placeActor(o, sp, idx, true);
    }
    if (o.char !== p.char) {
      o.char = p.char;
      const img = o.el.querySelector("img");
      img.src = helpers.charImg(p.char);
      img.dataset.seq = "";
      o.seq = "";
    }
    const plate = o.el.querySelector(".fx-plate");
    const label = `${esc(p.name)}${p.bot ? '<i class="bot-tag">BOT</i>' : ""}`;
    if (plate.innerHTML !== label) plate.innerHTML = label;
    return o;
  }
  function placeActor(o, spot, z, instant) {
    const moved = !instant && o.spot &&
      (Math.abs(o.spot.x - spot.x) > 1.5 || Math.abs(o.spot.y - spot.y) > 1.5);
    o.spot = spot;
    if (moved) {
      o.el.classList.add("walking");
      clearTimeout(o.walkTimer);
      o.walkTimer = setTimeout(() => o.el.classList.remove("walking"), 920);
    }
    if (instant) o.el.classList.add("noanim");
    o.el.style.left = spot.x + "%";
    o.el.style.top = spot.y + "%";
    o.el.style.width = spot.w + "%";
    o.el.style.zIndex = String(20 + z);
    if (instant) requestAnimationFrame(() => o.el.classList.remove("noanim"));
  }

  function renderLobby(V, helpers) {
    const mm = helpers.mm;
    q("#fxLobbyCount").textContent = V.players.length >= 10
      ? "လူ ၁၀/၁၀ ပြည့်ပြီ" : "လူ " + mm(V.players.length) + "/၁၀";
    q("#fxDoorLight").classList.toggle("on", V.players.length >= 10 || V.phase === "lobby");
    const cd = q("#fxLobbyCd");
    const sec = helpers.secondsLeft ? helpers.secondsLeft() : null;
    if (cd) {
      const show = (V.phase === "ready" || V.phase === "lobby") && sec != null;
      cd.style.display = show ? "block" : "none";
      if (show) cd.textContent = (V.phase === "ready" ? "အတည်ပြုရန် " : "ပွဲ စရန် ") + mm(sec) + " စက္ကန့်";
      cd.classList.toggle("urgent", show && sec <= 3);
    }
    const key = V.phase + "|" + V.myId + "|" +
      V.players.map(p => [p.id, p.char, p.name, p.bot ? 1 : 0, p.ready ? 1 : 0].join(":")).join(",");
    if (key === lastLobbyKey) return;
    lastLobbyKey = key;
    let html = "";
    for (let i = 0; i < 10; i++) {
      const p = V.players[i];
      if (!p) {
        html += `<div class="fx-card empty" style="animation-delay:${i * 70}ms"><div class="ph">?</div>
          <div class="nm">နေရာလွတ်</div><div class="st">စောင့်နေသည်</div></div>`;
        continue;
      }
      const ready = p.ready || V.phase === "lobby";
      html += `<div class="fx-card${p.id === V.myId ? " me" : ""}" style="animation-delay:${i * 70}ms">
        <div class="no">${mm(i + 1)}</div>
        <div class="ph"><img src="${helpers.charImg(p.char)}" alt=""></div>
        <div class="nm">${esc(p.name)}</div>
        <div class="st ${ready ? "ok" : ""}">${ready ? "✓ အသင့်" : "စောင့်နေသည်"}${p.bot ? " · BOT" : ""}</div></div>`;
    }
    q("#fxCards").innerHTML = html;
  }

  function renderStudio(V, helpers) {
    const bySide = { "-1": [], "0": [], "1": [] };
    V.players.forEach(p => {
      const side = V.positions[p.id];
      bySide[side == null ? "-1" : String(side)].push(p);
    });
    const seen = new Set();
    V.players.forEach((p, i) => {
      seen.add(p.id);
      const o = ensureActor(p, helpers, i);
      const side = V.positions[p.id];
      const out = !!(p.eliminated || !p.alive);
      let spot, z = i;
      if (V.phase === "champion" && V.champion) {
        if (p.id === V.champion.winnerId) {
          spot = { x: 50, y: 58.6, w: 24 }; z = 40;
        } else if (out) {
          const outs = V.players.filter(x => x.eliminated || !x.alive);
          const oi = Math.max(0, outs.indexOf(p));
          const ox = [9, 19, 29, 38, 62, 71, 81, 91, 14, 86][oi % 10];
          spot = { x: ox, y: oi < 8 ? 55.6 : 58.2, w: 12.5 }; z = 5;
        } else {
          spot = PLATFORM_SPOTS[i % PLATFORM_SPOTS.length];
        }
      } else if (V.regroup && V.phase === "reveal" && V.reveal && !V.reveal.revive) {
        if (out) {
          /* eliminated: walk off the stage edge and fade — no grey linger */
          const outs = V.players.filter(x => (x.eliminated || !x.alive));
          const oi = Math.max(0, outs.indexOf(p));
          const exitSide = side == null ? (oi % 2) : side;
          spot = { x: exitSide === 0 ? -9 : 109, y: 90 + (oi % 3) * 2.5, w: 11 }; z = 5;
        } else {
          const alive = V.players.filter(x => x.alive && !x.eliminated);
          spot = PLATFORM_SPOTS[Math.max(0, alive.indexOf(p)) % PLATFORM_SPOTS.length];
        }
      } else if (side == null) {
        spot = PLATFORM_SPOTS[i % PLATFORM_SPOTS.length];
      } else {
        const list = bySide[String(side)];
        spot = zoneSpot(side, list.indexOf(p));
        z = 24 + spot.row * 4 + list.indexOf(p);
      }
      placeActor(o, spot, z, false);
      o.el.dataset.row = spot.row == null ? "" : String(spot.row);
      o.el.classList.toggle("inzone", side != null && !(V.regroup && V.phase === "reveal"));
      o.el.classList.toggle("densezone", side != null && bySide[String(side)].length > 6 && p.id !== V.myId);
      o.el.classList.toggle("exiting", !!(V.regroup && V.phase === "reveal" && V.reveal && !V.reveal.revive && out));
      o.el.classList.toggle("out", out && V.phase !== "question");
      o.el.classList.toggle("me", p.id === V.myId);
      const seq = out ? "think"
        : V.phase === "champion" && V.champion && p.id === V.champion.winnerId ? "celebrate"
        : V.phase === "reveal" && V.reveal && !V.reveal.revive && side === V.reveal.correct ? "celebrate"
        : V.phase === "question" ? "think" : "idle";
      if (o.seq !== seq) { o.seq = seq; setSeq(o.el, p.char || "taikpon", seq); }
    });
    for (const [id, o] of Array.from(actors)) {
      if (!seen.has(id)) { o.el.remove(); actors.delete(id); }
    }

    const revealed = !!(V.reveal && V.phase === "reveal" && !V.reveal.revive);
    zoneEls.forEach((z, side) => {
      z.classList.toggle("win", revealed && V.reveal.correct === side);
      z.classList.toggle("lose", revealed && V.reveal.correct !== side);
      z.classList.toggle("chosen", V.myChoice === side);
    });

    root.classList.toggle("is-champion", V.phase === "champion");
    if (V.phase === "reveal" && lastPhase !== "reveal") {
      const fl = q("#fxFlash");
      if (fl) { fl.classList.remove("go"); void fl.offsetWidth; fl.classList.add("go"); }
    }
    lastPhase = V.phase;
    const hostSeq = V.phase === "reveal" || V.phase === "champion" ? "celebrate" : "talk";
    setSeq(hostEl, "host", hostSeq);
    const bub = V.phase === "reveal" && V.reveal
      ? (V.reveal.revive ? "အားလုံး မှားသွားပါတယ်!" : (V.reveal.correct === 0 ? "က" : "ခ") + " ဘက် အမှန်ပါ!")
      : V.phase === "champion" ? "ချန်ပီယံ ဖြစ်ပါပြီ!" : "";
    bubbleEl.textContent = bub;
    bubbleEl.classList.toggle("on", !!bub);
    confEl.classList.toggle("on", V.phase === "champion");
  }

  function resetSceneTransform() {
    if (!sceneEl) return;
    sceneEl.style.transition = "none";
    sceneEl.style.transform = "";
    void sceneEl.offsetWidth;
    sceneEl.style.transition = "";
  }
  function stopSpecCamera() {
    if (specTimer) { clearInterval(specTimer); specTimer = null; }
    if (sceneEl && !preview) resetSceneTransform();
  }
  function startSpecCamera() {
    if (specTimer || preview) return;
    const shots = [
      "scale(1) translate(0,0)",
      "scale(1.16) translate(0,4.5%)",
      "scale(1.1) translate(2.5%,1.5%)",
      "scale(1.1) translate(-2.5%,1.5%)"
    ];
    const apply = () => { sceneEl.style.transform = shots[specShot % shots.length]; specShot++; };
    apply();
    specTimer = setInterval(apply, 4200);
  }

  function update(V, helpers) {
    build();
    if (preview) return; /* preview owns the scene until it ends */
    root.style.display = "block";
    const inLobby = ["idle", "ready", "lobby"].includes(V.phase);
    setScene(inLobby ? "lobby" : "studio");
    if (!specTimer) resetSceneTransform();

    const specMode = !inLobby && (helpers.isSpectator ? helpers.isSpectator() : V.role !== "player");
    root.classList.toggle("spec", specMode);
    if (specMode && V.phase !== "champion") startSpecCamera(); else stopSpecCamera();

    q("#fxWatching").textContent = "ကြည့်သူ " + helpers.mmNum(V.watching);
    q("#fxSpecChip").style.display = specMode ? "block" : "none";
    q("#fxMute").onclick = helpers.mute;
    q("#fxMute").textContent = helpers.muted() ? "အသံ ပိတ်" : "အသံ ဖွင့်";

    if (inLobby) renderLobby(V, helpers); else renderStudio(V, helpers);
    if (inLobby) confEl.classList.remove("on");

    /* Question: always visible in studio while a question exists, except the
       reveal card replaces it and champion panel takes over. */
    const question = V.question;
    const showQ = !inLobby && !!question && V.phase !== "champion" &&
      !(V.phase === "reveal" && V.reveal);
    q("#fxQuestion").style.display = showQ ? "block" : "none";
    if (showQ) {
      q("#fxQCat").textContent = helpers.qCat(question);
      q("#fxQText").textContent = question.q;
      const qk = V.round + "|" + question.q;
      if (qk !== lastQKey) {
        lastQKey = qk;
        const qe = q("#fxQuestion");
        qe.classList.remove("slidein"); void qe.offsetWidth; qe.classList.add("slidein");
      }
    }

    const answers = q("#fxAnswers");
    answers.style.display = !inLobby && !specMode && question && V.phase !== "champion" ? "flex" : "none";
    if (question) {
      const L = q("#fxAnsL"), R = q("#fxAnsR");
      const cnt = s => Object.values(V.positions || {}).filter(v => v === s).length;
      const plate = (letter, text, n) =>
        `<span class="fx-ans-main">${letter} · ${esc(text)}</span>` +
        `<span class="fx-ans-count">${n ? helpers.mm(n) + " ယောက် ရွေးထား" : "ရွေးရန် နှိပ်ပါ"}</span>`;
      L.innerHTML = plate("က", question.choices[0], cnt(0));
      R.innerHTML = plate("ခ", question.choices[1], cnt(1));
      const can = V.phase === "question" && helpers.iAmAlive();
      L.disabled = R.disabled = !can;
      L.classList.toggle("sel", V.myChoice === 0);
      R.classList.toggle("sel", V.myChoice === 1);
      L.onclick = () => helpers.choose(0);
      R.onclick = () => helpers.choose(1);
    }

    const guessEl = q("#fxGuess");
    const showGuess = specMode && question && V.phase !== "champion";
    guessEl.style.display = showGuess ? "block" : "none";
    if (showGuess && helpers.guessState) {
      const g = helpers.guessState(), mm = helpers.mm;
      q("#fxGuessBarL").style.width = g.pctLeft + "%";
      q("#fxGuessBarR").style.width = g.pctRight + "%";
      q("#fxGuessLabL").textContent = "က · " + mm(g.pctLeft) + "%";
      q("#fxGuessLabR").textContent = "ခ · " + mm(g.pctRight) + "%";
      q("#fxGuessTotal").textContent = g.total
        ? "(ခန့်မှန်းသူ " + helpers.mmNum(g.total) + " ယောက်)" : "";
      const gl = q("#fxGuessL"), gr = q("#fxGuessR");
      gl.disabled = gr.disabled = !g.canGuess;
      gl.classList.toggle("sel", g.myGuess === 0);
      gr.classList.toggle("sel", g.myGuess === 1);
      gl.onclick = () => helpers.guess && helpers.guess(0);
      gr.onclick = () => helpers.guess && helpers.guess(1);
    }

    const qb = q("#fxQueueBar");
    qb.style.display = specMode && V.phase !== "champion" ? "flex" : "none";
    if (specMode && helpers.queueInfo) {
      const qi = helpers.queueInfo();
      const elim = helpers.eliminated && helpers.eliminated();
      q("#fxQueueTxt").textContent = elim
        ? "ထွက်ပြီးပါပြီ — ကြည့်သူအဖြစ် ဆက်ကြည့်ပါ"
        : qi.role === "queue" && qi.pos
          ? "တန်းစီနေပါတယ် · အဆင့် " + helpers.mm(qi.pos) + " / " + helpers.mm(qi.len || qi.pos)
          : "နောက်ပွဲမှာ ကိုယ်တိုင် ဝင်ကစားနိုင်ပါတယ်";
      const btn = q("#fxQueueBtn");
      btn.textContent = elim ? "နောက်ပွဲ တန်းစီမယ်" : "တန်းစီဝင်မယ်";
      btn.style.display = qi.role === "queue" && !elim ? "none" : "block";
      btn.onclick = () => helpers.joinQueue && helpers.joinQueue();
    }

    const reacts = q("#fxReacts");
    reacts.style.display = specMode ? "flex" : "none";
    if (specMode && helpers.reactions) {
      const counts = helpers.reactions();
      reacts.querySelectorAll("button").forEach(b => {
        b.querySelector("b").textContent = helpers.mmNum(counts[b.dataset.r] || 0);
        b.onclick = () => {
          if (helpers.react) helpers.react(b.dataset.r);
          const f = document.createElement("i");
          f.className = "fx-float";
          f.textContent = b.querySelector("span").textContent;
          b.appendChild(f);
          setTimeout(() => f.remove(), 1600);
        };
      });
    }

    q("#fxStatus").textContent = inLobby ? "" : helpers.statusLine();
    q("#fxStatus").style.display = inLobby ? "none" : "block";

    const lobbyUI = q("#fxLobbyUI");
    lobbyUI.style.display = inLobby ? "block" : "none";
    if (inLobby) {
      q("#fxLobbyStatus").textContent = helpers.statusLine();
      const ready = q("#fxReady");
      ready.style.display = helpers.showReady() ? "block" : "none";
      ready.onclick = helpers.ready;
      q("#fxWatch").textContent = V.role === "spectator"
        ? "ကစားသူအဖြစ် တန်းစီမယ်" : "ကြည့်သူအဖြစ် ကြည့်မယ်";
      q("#fxWatch").onclick = helpers.watch;
      q("#fxLeave").style.display = V.role === "spectator" ? "none" : "block";
      q("#fxLeave").onclick = helpers.leave;
    }

    const reveal = q("#fxReveal");
    if (!inLobby && V.reveal && V.phase === "reveal") {
      reveal.style.display = "block";
      reveal.innerHTML = helpers.revealHtml();
    } else reveal.style.display = "none";

    const champ = q("#fxChamp");
    if (!inLobby && V.phase === "champion" && V.champion) {
      champ.style.display = "block";
      const html = helpers.champHtml();
      if (champ.dataset.html !== html) {
        champ.dataset.html = html;
        champ.innerHTML = html;
      }
      const again = champ.querySelector("#wAgain");
      if (again) again.onclick = helpers.again;
      const home = champ.querySelector("#wHome");
      if (home) home.onclick = helpers.home;
    } else {
      champ.style.display = "none";
      champ.dataset.html = "";
    }

    const chatBtn = q("#fxChatBtn");
    chatBtn.style.display = inLobby ? "none" : "block";
    chatBtn.textContent = specMode
      ? "Chat" + (helpers.chatCount && helpers.chatCount() ? " · " + helpers.mm(helpers.chatCount()) : "")
      : "Chat · ခန့်မှန်း";
    const drawer = q("#fxDrawer");
    if (drawer.style.display !== "none") helpers.fillDrawer(drawer);
  }

  /* Preview: same fixed scene; ONE transform on the whole scene container. */
  function playPreview(players, helpers, done) {
    build();
    stopSpecCamera();
    root.style.display = "block";
    root.classList.remove("spec");
    setScene("studio");
    confEl.classList.remove("on");
    ["#fxQuestion", "#fxAnswers", "#fxGuess", "#fxQueueBar", "#fxReacts",
     "#fxReveal", "#fxChamp", "#fxLobbyUI", "#fxChatBtn", "#fxDrawer", "#fxStatus"]
      .forEach(s => { q(s).style.display = "none"; });
    q("#fxWatching").textContent = "";
    q("#fxMute").onclick = helpers.mute;
    q("#fxMute").textContent = helpers.muted() ? "အသံ ပိတ်" : "အသံ ဖွင့်";

    const seen = new Set();
    players.slice(0, 10).forEach((p, i) => {
      seen.add(p.id);
      const o = ensureActor(p, helpers, i);
      placeActor(o, PLATFORM_SPOTS[i % PLATFORM_SPOTS.length], i, true);
      o.el.classList.remove("out", "me");
      o.seq = "idle";
      setSeq(o.el, p.char || "taikpon", "idle");
    });
    for (const [id, o] of Array.from(actors)) {
      if (!seen.has(id)) { o.el.remove(); actors.delete(id); }
    }
    zoneEls.forEach(z => z.classList.remove("win", "lose", "chosen"));

    preview = { done };
    const skip = q("#fxSkip");
    skip.style.display = "block";
    skip.onclick = endPreview;

    const shot = (transform, pose, bubble) => {
      sceneEl.style.transform = transform;
      setSeq(hostEl, "host", pose);
      bubbleEl.textContent = bubble || "";
      bubbleEl.classList.toggle("on", !!bubble);
    };
    shot("scale(1) translate(0,0)", "idle", "");
    previewTimers = [
      setTimeout(() => shot("scale(1.55) translate(0,10%)", "wave", "မင်္ဂလာပါ ရှင်!"), 1500),
      setTimeout(() => shot("scale(1.06) translate(0,1%)", "talk", "ပြိုင်ပွဲဝင်များ အသင့်ပါ!"), 3900),
      setTimeout(endPreview, 6100)
    ];
  }
  function endPreview() {
    if (!preview) return;
    const done = preview.done;
    preview = null;
    previewTimers.forEach(clearTimeout);
    previewTimers = [];
    if (root) {
      q("#fxSkip").style.display = "none";
      resetSceneTransform();
      bubbleEl.classList.remove("on");
    }
    if (done) done();
  }

  function hide() {
    endPreviewSilent();
    stopSpecCamera();
    if (root) {
      root.style.display = "none";
      root.classList.remove("spec");
      const drawer = q("#fxDrawer");
      if (drawer) drawer.style.display = "none";
      confEl.classList.remove("on");
    }
  }
  function endPreviewSilent() {
    preview = null;
    previewTimers.forEach(clearTimeout);
    previewTimers = [];
    if (root) {
      q("#fxSkip").style.display = "none";
      resetSceneTransform();
    }
  }
  function setTimer(frac) {
    if (!root) return;
    const fill = q("#fxQTimerFill");
    if (!fill) return;
    const f = Math.max(0, Math.min(1, frac));
    fill.style.transform = "scaleX(" + f + ")";
    fill.classList.toggle("low", f > 0 && f <= 0.3);
    const qe = q("#fxQuestion");
    if (qe) qe.classList.toggle("urgent", f > 0 && f <= 0.3);
  }

  window.SQWorld = { update, playPreview, hide, setTimer, build };
})();
