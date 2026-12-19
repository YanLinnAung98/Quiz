"use strict";
/* ShweQuiz live renderer v18 — FIXED PORTRAIT STAGE + social comment overlay
 * + host lines / difficulty ramp / final duel / revive / champion podium.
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
  /* v17 comment overlay state */
  let commentSeen = new Set(), commentQueue = [], commentVisible = [];
  let commentSeeded = false, commentPumpTimer = null, lastHelpers = null;
  /* v18 host-line / round-card / prize count-up state */
  let lastV = null, hostTimer = null, roundCardTimer = null, roundCardKey = "";
  let prizeRaf = null;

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
            <div class="fx-bubble fx18-bubble" id="fxBubble"></div>
            <img alt="" data-motion="host:talk">
          </div>
          <div class="fx-whiteplat"></div>
          ${platformSpotsHtml()}
          ${zoneHtml(0)}${zoneHtml(1)}
          <div class="fx18-vs" id="fx18Vs" style="display:none" aria-hidden="true">VS</div>
          <div class="fx-actors" id="fxActors"></div>
          <div class="fx-audience">${audienceHtml()}</div>
        </div>
      </div>

      <div class="fx-confetti" id="fxConfetti" aria-hidden="true"></div>
      <div class="fx-frame" aria-hidden="true"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></div>

      <div class="fx-topbar">
        <button class="fx-exit" id="fxExit" type="button" aria-label="Live show က ထွက်မယ်">✕<span>ထွက်မယ်</span></button>
        <span class="fx-live">LIVE</span><span class="fx-title">ရှင်သန်ဉာဏ်စမ်း</span>
        <span class="fx-ver">v29</span>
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
      <div class="fx18-diffbadge" id="fx18DiffBadge" style="display:none" aria-hidden="true"><b class="fx18-diff-label"></b><span class="fx18-diff-round"></span></div>
      <div class="fx18-roundcard" id="fx18RoundCard" style="display:none" aria-hidden="true"><b class="fx18-rc-round"></b><span class="fx18-rc-alive"></span><span class="fx18-rc-diff"></span></div>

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
        <div class="fx-roombar" id="fxRoomBar" style="display:none">
          <span id="fxRoomCode"></span>
          <button id="fxShareRoom" type="button">လင့်ခ် မျှဝေ</button>
          <button id="fxBotsToggle" type="button" style="display:none">Bot ဖြည့်</button>
          <button id="fxStartPrivate" type="button" style="display:none">ပွဲ စမယ်</button>
        </div>
        <div class="fx-lobbybtns">
          <button id="fxWatch" type="button">ကြည့်သူအဖြစ် ကြည့်မယ်</button>
          <button id="fxLeave" type="button">တန်းစီက ထွက်မယ်</button>
        </div>
      </div>

      <div class="fx-comments" id="fxComments" aria-live="polite" aria-label="Live comment များ"></div>
      <div class="fx-commentbar" id="fxCommentBar" style="display:none">
        <div class="fx-commentpill" id="fxCommentPill">
          <input id="fxCommentInput" maxlength="120" placeholder="comment ရေးပါ…" aria-label="comment ရေးပါ">
          <button id="fxCommentSend" type="button">ပို့မယ်</button>
        </div>
        <div class="fx-commentnote" id="fxCommentNote" style="display:none"></div>
      </div>

      <div class="fx-exitconfirm" id="fxExitConfirm" style="display:none" role="alertdialog" aria-modal="true" aria-labelledby="fxExitTitle">
        <div class="fx-exitcard">
          <b id="fxExitTitle">Live show က ထွက်မှာ သေချာလား</b>
          <p id="fxExitBody"></p>
          <div class="fx-exitbtns">
            <button id="fxExitCancel" type="button">ဆက်ကြည့်မယ်</button>
            <button id="fxExitYes" type="button">ထွက်မယ်</button>
          </div>
        </div>
      </div>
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
    root.querySelector("#fxExit").onclick = openExitConfirm;
    root.querySelector("#fxExitCancel").onclick = closeExitConfirm;
    root.querySelector("#fxExitConfirm").addEventListener("click", e => {
      if (e.target.id === "fxExitConfirm") closeExitConfirm();
    });
    root.querySelector("#fxExitYes").onclick = () => {
      closeExitConfirm();
      if (lastHelpers && lastHelpers.confirmExit) lastHelpers.confirmExit();
    };
    const sendComment = () => {
      const input = root.querySelector("#fxCommentInput");
      if (lastHelpers && lastHelpers.sendChat && lastHelpers.sendChat(input.value)) {
        input.value = "";
        input.blur();
      }
    };
    root.querySelector("#fxCommentSend").onclick = sendComment;
    root.querySelector("#fxCommentInput").addEventListener("keydown", e => {
      if (e.key === "Enter") sendComment();
    });
    return root;
  }

  const q = s => root.querySelector(s);

  /* ---------- v17 exit confirm (always-visible ✕ ထွက်မယ်) ---------- */
  function openExitConfirm() {
    if (!root) return;
    const info = lastHelpers && lastHelpers.exitInfo
      ? lastHelpers.exitInfo()
      : { title: "Live show က ထွက်မှာ သေချာလား", body: "Live ပင်မသို့ ပြန်သွားပါမယ်။", confirm: "ထွက်မယ်" };
    q("#fxExitTitle").textContent = info.title;
    q("#fxExitBody").textContent = info.body;
    q("#fxExitYes").textContent = info.confirm || "ထွက်မယ်";
    q("#fxExitConfirm").style.display = "flex";
  }
  function closeExitConfirm() {
    if (root) q("#fxExitConfirm").style.display = "none";
  }
  function requestExit() { build(); openExitConfirm(); }

  /* ---------- v17 social live comment overlay ----------
     Max 3 lines bottom-left, pointer-events none. New comment slides in at
     the bottom, the stack scrolls up, the oldest fades/collapses out.
     Each comment also fades on its own after ~6s. Held anti-cheat messages
     arrive as a batch at reveal and play through the same queue. */
  function commentKey(m) {
    return m.key || [m.ts || "", m.from || "", m.char || "", m.text || ""].join("|");
  }
  function resetComments() {
    commentSeen = new Set(); commentQueue = []; commentSeeded = false;
    commentVisible.forEach(v => { clearTimeout(v.timer); v.el.remove(); });
    commentVisible = [];
    if (commentPumpTimer) { clearTimeout(commentPumpTimer); commentPumpTimer = null; }
    if (root) q("#fxComments").innerHTML = "";
  }
  function syncComments(helpers) {
    const list = helpers.chatMessages ? helpers.chatMessages() : [];
    const fresh = list.filter(m => !commentSeen.has(commentKey(m)));
    fresh.forEach(m => commentSeen.add(commentKey(m)));
    if (!fresh.length) return;
    /* first sync (joining mid-show): seed history silently, show last 3 */
    const show = commentSeeded ? fresh.slice(-12) : fresh.slice(-3);
    commentSeeded = true;
    commentQueue.push(...show);
    if (commentQueue.length > 12) commentQueue = commentQueue.slice(-12);
    pumpComments(helpers);
  }
  function pumpComments(helpers) {
    if (commentPumpTimer || !commentQueue.length) return;
    showComment(commentQueue.shift(), helpers);
    if (commentQueue.length) {
      /* batch (reveal) plays through briskly, live chat shows at once */
      commentPumpTimer = setTimeout(() => {
        commentPumpTimer = null;
        pumpComments(helpers);
      }, commentVisible.length >= 3 ? 650 : 120);
    }
  }
  function showComment(m, helpers) {
    const box = q("#fxComments");
    const el = document.createElement("div");
    el.className = "fx-comment";
    const avatar = helpers.avatarImg ? helpers.avatarImg(m.char) : null;
    const photoUrl = (window.SQ_AVATAR && m.avatarVersion)
      ? SQ_AVATAR.urlFor(m.avatarName || m.from, m.avatarVersion) : null;
    el.innerHTML = (photoUrl
      ? `<img class="fx-cavatar fx-cphoto" src="${photoUrl}" alt="" onerror="this.onerror=null;this.src='${avatar || ""}'">`
      : avatar
      ? `<img class="fx-cavatar" src="${avatar}" alt="">`
      : `<span class="fx-cavatar fx-cdot">${esc(String(m.from || "?").slice(0, 1))}</span>`) +
      `<span class="fx-cbody"><b>${esc(m.from)}</b> ${esc(m.text)}</span>`;
    box.appendChild(el);
    const item = { el, timer: null };
    commentVisible.push(item);
    requestAnimationFrame(() => el.classList.add("in"));
    while (commentVisible.length > 3) retireComment(commentVisible.shift());
    item.timer = setTimeout(() => {
      const i = commentVisible.indexOf(item);
      if (i >= 0) commentVisible.splice(i, 1);
      retireComment(item);
    }, 6000);
  }
  function retireComment(item) {
    if (!item || item.retiring) return;
    item.retiring = true;
    clearTimeout(item.timer);
    const el = item.el;
    el.style.height = el.offsetHeight + "px";
    void el.offsetHeight;
    el.classList.add("out");
    setTimeout(() => el.remove(), 420);
  }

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
    let platePhoto = "";
    if (window.SQ_AVATAR && !p.bot) {
      if (p.avatarVersion) platePhoto = SQ_AVATAR.thumbHtml(
        { name: p.avatarName || p.name, version: p.avatarVersion, char: p.char, cls: "sq-photo-xs" });
      else if (helpers.isMe && helpers.isMe(p) && SQ_AVATAR.hasPhoto())
        platePhoto = SQ_AVATAR.thumbHtml({ me: true, char: p.char, cls: "sq-photo-xs" });
    }
    const label = `${platePhoto}${esc(p.name)}${p.bot ? '<i class="bot-tag">BOT</i>' : ""}`;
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
      V.players.map(p => [p.id, p.char, p.name, p.bot ? 1 : 0, p.ready ? 1 : 0, p.avatarVersion || 0].join(":")).join(",");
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
      const hasPhoto = window.SQ_AVATAR && !p.bot &&
        (p.avatarVersion || (p.id === V.myId && SQ_AVATAR.hasPhoto()));
      const photoHtml = hasPhoto ? SQ_AVATAR.badgeHtml(
        { me: p.id === V.myId, name: p.avatarName || p.name,
          version: p.avatarVersion || 0, char: p.char, cls: "sq-photo-fill" }) : "";
      html += `<div class="fx-card${p.id === V.myId ? " me" : ""}" style="animation-delay:${i * 70}ms">
        <div class="no">${mm(i + 1)}</div>
        <div class="ph">${hasPhoto ? `<span class="fx-card-photo">${photoHtml}</span>`
          : `<img src="${helpers.charImg(p.char)}" alt="">`}</div>
        <div class="nm">${esc(p.name)}</div>
        <div class="st ${ready ? "ok" : ""}">${ready ? "✓ အသင့်" : "စောင့်နေသည်"}${p.bot ? " · BOT" : ""}</div></div>`;
    }
    q("#fxCards").innerHTML = html;
  }

  /* v18 host line -> bubble near host + talk/celebrate/idle seq sync.
     Fresh line (~2.5s): talk (celebrate for reveal-correct/champion),
     then idle. Bubble: question shows intro/warning line ~4.2s only (never
     covers the question card for long; parent CSS .fx18-bubble-q places
     it beside the host), reveal/champion keep it for the phase. */
  function applyHost(V, helpers) {
    if (!root || preview) return;
    const hl = helpers && helpers.hostLine ? helpers.hostLine() : null;
    const now = Date.now();
    const age = hl && hl.at ? now - hl.at : Infinity;
    const celebrateKind = hl && (hl.kind === "revealCorrect" || hl.kind === "champion");
    setSeq(hostEl, "host", age < 2500 ? (celebrateKind ? "celebrate" : "talk") : "idle");
    let show = false;
    if (hl && hl.text) {
      if (V.phase === "question") show = age < 4200;
      else if (V.phase === "reveal" || V.phase === "champion") show = true;
    }
    const text = show ? hl.text : "";
    if (bubbleEl.textContent !== text) {
      bubbleEl.textContent = text;
      if (text) { bubbleEl.classList.remove("on"); void bubbleEl.offsetWidth; }
    }
    bubbleEl.classList.toggle("on", !!text);
    bubbleEl.classList.toggle("fx18-bubble-q", V.phase === "question");
    bubbleEl.className = bubbleEl.className.replace(/\bfx18-line-\S+/g, "").replace(/\s+/g, " ").trim();
    if (hl && hl.kind) bubbleEl.classList.add("fx18-line-" + hl.kind);
    /* re-apply at freshness/TTL boundaries so talk->idle and the question
       bubble fade happen without waiting for the next server message */
    clearTimeout(hostTimer);
    if (hl && hl.at && ["question", "reveal", "champion"].includes(V.phase)) {
      const nextAt = [hl.at + 2500, V.phase === "question" ? hl.at + 4200 : 0]
        .filter(t => t > now).sort((a, b) => a - b)[0];
      if (nextAt) hostTimer = setTimeout(() => {
        if (lastV && lastHelpers && root.style.display !== "none") applyHost(lastV, lastHelpers);
      }, nextAt - now + 30);
    }
  }

  /* v18 difficulty badge/root lighting classes, VS badge, round intro card */
  function applyFx18(V, helpers, inLobby) {
    const info = helpers.difficultyInfo ? helpers.difficultyInfo() : null;
    const inRound = !inLobby && ["question", "reveal"].includes(V.phase);
    ["easy", "medium", "hard", "final"].forEach(k =>
      root.classList.toggle("diff-" + k, inRound && !!info && info.key === k));
    const badge = q("#fx18DiffBadge");
    badge.style.display = inRound && info ? "flex" : "none";
    if (inRound && info) {
      badge.querySelector(".fx18-diff-label").textContent = info.label;
      badge.querySelector(".fx18-diff-round").textContent = "အကျော့ " + helpers.mm(info.round);
    }
    q("#fx18Vs").style.display =
      !inLobby && V.duel && ["question", "reveal"].includes(V.phase) ? "flex" : "none";
    if (inLobby) root.classList.remove("is-duel", "is-revive", "is-champion");
    /* round intro card: ~1.4s, pointer-events none (parent CSS), answers
       stay usable underneath */
    const card = q("#fx18RoundCard");
    const showCard = V.phase === "question" && V.roundIntroRound === V.round &&
      V.roundIntroAt && Date.now() - V.roundIntroAt < 1400;
    if (showCard) {
      const key = V.round + "|" + V.roundIntroAt;
      if (roundCardKey !== key) {
        roundCardKey = key;
        card.querySelector(".fx18-rc-round").textContent = "အလှည့် " + helpers.mm(V.round);
        card.querySelector(".fx18-rc-alive").textContent = "ကျန်သူ " + helpers.mm(V.aliveCount) + " ယောက်";
        card.querySelector(".fx18-rc-diff").textContent = info ? info.label : "";
        card.classList.toggle("fx18-duel-card", !!V.duel);
        card.style.display = "flex";
        card.classList.remove("fx18-show"); void card.offsetWidth; card.classList.add("fx18-show");
        clearTimeout(roundCardTimer);
        roundCardTimer = setTimeout(() => {
          card.classList.remove("fx18-show");
          card.style.display = "none";
        }, Math.max(0, 1400 - (Date.now() - V.roundIntroAt)));
      }
    } else if (V.phase !== "question") {
      clearTimeout(roundCardTimer);
      card.classList.remove("fx18-show");
      card.style.display = "none";
      roundCardKey = "";
    }
  }

  /* v18 champion prize count-up (mmNum formatting, ~1.4s ease-out) */
  function animatePrize(helpers) {
    const el = q("#fx18PrizeCount");
    if (!el) return;
    const target = parseInt(el.dataset.prize, 10) || 0;
    if (prizeRaf) cancelAnimationFrame(prizeRaf);
    if (!target) { el.textContent = helpers.mmNum(0); return; }
    const t0 = performance.now(), dur = 1400;
    const step = t => {
      const pr = Math.min(1, (t - t0) / dur);
      el.textContent = helpers.mmNum(Math.round(target * (1 - Math.pow(1 - pr, 3))));
      if (pr < 1) prizeRaf = requestAnimationFrame(step);
    };
    prizeRaf = requestAnimationFrame(step);
  }

  function renderStudio(V, helpers) {
    const bySide = { "-1": [], "0": [], "1": [] };
    V.players.forEach(p => {
      const side = V.positions[p.id];
      /* duel choices 0-3: legacy zones only know 0/1 (duel overlay is on top) */
      bySide[side === 0 || side === 1 ? String(side) : "-1"].push(p);
    });
    const seen = new Set();
    V.players.forEach((p, i) => {
      seen.add(p.id);
      const o = ensureActor(p, helpers, i);
      const rawSide = V.positions[p.id];
      const side = rawSide === 0 || rawSide === 1 ? rawSide : null;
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
      } else if (V.regroup && V.phase === "reveal" && V.reveal) {
        /* revive: nobody exits — every alive actor walks back to a platform
           spot; previously-eliminated actors stay offstage */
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
        : V.phase === "reveal" && V.reveal && (V.reveal.revive || side === V.reveal.correct) ? "celebrate"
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
    root.classList.toggle("is-duel", !!V.duel && ["question", "reveal"].includes(V.phase));
    root.classList.toggle("is-revive", V.phase === "reveal" && !!(V.reveal && V.reveal.revive));
    if (V.phase === "reveal" && lastPhase !== "reveal") {
      const fl = q("#fxFlash");
      if (fl) { fl.classList.remove("go"); void fl.offsetWidth; fl.classList.add("go"); }
    }
    lastPhase = V.phase;
    applyHost(V, helpers);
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
    if (!specTimer) return;
    clearInterval(specTimer); specTimer = null;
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
    lastHelpers = helpers;
    lastV = V;
    if (preview) return; /* preview owns the scene until it ends */
    root.style.display = "block";
    const inLobby = ["idle", "ready", "lobby"].includes(V.phase);
    setScene(inLobby ? "lobby" : "studio");

    const specMode = !inLobby && (helpers.isSpectator ? helpers.isSpectator() : V.role !== "player");
    root.classList.toggle("spec", specMode);
    if (specMode && V.phase !== "champion") startSpecCamera(); else stopSpecCamera();
    /* v18 duel zoom: whole-scene transform only; in spectator mode the
       broadcast camera owns the transform, so no fight over it */
    const duelZoom = !inLobby && !specMode && V.duel && ["question", "reveal"].includes(V.phase);
    if (duelZoom) {
      if (sceneEl.style.transform !== "scale(1.08) translateY(1.5%)")
        sceneEl.style.transform = "scale(1.08) translateY(1.5%)";
    } else if (!specTimer && sceneEl.style.transform) {
      sceneEl.style.transform = "";
    }
    applyFx18(V, helpers, inLobby);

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
    const showReacts = specMode || (!inLobby && ["reveal", "champion"].includes(V.phase));
    reacts.style.display = showReacts ? "flex" : "none";
    if (showReacts && helpers.reactions) {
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
      q("#fxLeave").onclick = openExitConfirm;
      /* v27 private room bar */
      const room = helpers.roomInfo ? helpers.roomInfo() : null;
      const rb = q("#fxRoomBar");
      if (rb) {
        rb.style.display = room && room.private ? "flex" : "none";
        if (room && room.private) {
          q("#fxRoomCode").textContent =
            (room.mode === "duel" ? "1v1 အခန်း" : "ကိုယ်ပိုင်အခန်း") + " · ကုဒ် " + (room.code || "");
          q("#fxShareRoom").onclick = () => helpers.shareRoom && helpers.shareRoom();
          const bt = q("#fxBotsToggle");
          bt.style.display = room.isHost ? "block" : "none";
          bt.textContent = "Bot ဖြည့်: " + (room.botsFill ? "ဖွင့်" : "ပိတ်");
          bt.onclick = () => helpers.toggleBots && helpers.toggleBots();
          const st = q("#fxStartPrivate");
          st.style.display = room.isHost && V.phase !== "lobby" ? "block" : "none";
          st.onclick = () => helpers.startPrivate && helpers.startPrivate();
        }
      }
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
      let champChanged = false;
      if (champ.dataset.html !== html) {
        champ.dataset.html = html;
        champ.innerHTML = html;
        champChanged = true;
      }
      const again = champ.querySelector("#wAgain");
      if (again) again.onclick = helpers.again;
      const share = champ.querySelector("#wShare");
      if (share) share.onclick = () => helpers.shareChampion && helpers.shareChampion();
      const home = champ.querySelector("#wHome");
      if (home) home.onclick = helpers.home;
      if (champChanged) animatePrize(helpers);
    } else {
      champ.style.display = "none";
      champ.dataset.html = "";
      if (prizeRaf) { cancelAnimationFrame(prizeRaf); prizeRaf = null; }
    }

    /* v17 comment overlay + input bar. Positioned above whichever bottom
       control stack is live (answers / guess+queue / lobby buttons / champ
       panel) so it never covers the contestant controls. Anti-cheat: an
       alive player in question phase sees NO comments and a locked note;
       held messages sync in at reveal. */
    const chatSt = helpers.chatState ? helpers.chatState() : { canChat: true, note: "" };
    const commentsEl = q("#fxComments"), barEl = q("#fxCommentBar");
    let barBottom;
    if (inLobby) barBottom = (helpers.showReady() ? 156 : 96) +
      (helpers.roomInfo && helpers.roomInfo().private ? 46 : 0);
    else if (V.phase === "champion") barBottom = 336;
    else if (specMode) barBottom = 198;
    else barBottom = 84;
    barEl.style.display = "flex";
    barEl.style.bottom = `calc(${barBottom}px + env(safe-area-inset-bottom,0px))`;
    q("#fxCommentPill").style.display = chatSt.canChat ? "flex" : "none";
    const noteEl = q("#fxCommentNote");
    noteEl.style.display = chatSt.canChat ? "none" : "block";
    noteEl.textContent = chatSt.note || "";
    commentsEl.style.bottom = `calc(${barBottom + 52}px + env(safe-area-inset-bottom,0px))`;
    if (chatSt.canChat) {
      commentsEl.style.display = "flex";
      syncComments(helpers);
    } else {
      commentsEl.style.display = "none";
    }
  }

  /* Preview: same fixed scene; ONE transform on the whole scene container. */
  function playPreview(players, helpers, done) {
    build();
    lastHelpers = helpers;
    stopSpecCamera();
    root.style.display = "block";
    root.classList.remove("spec", "is-duel", "is-revive", "is-champion",
      "diff-easy", "diff-medium", "diff-hard", "diff-final");
    setScene("studio");
    confEl.classList.remove("on");
    ["#fxQuestion", "#fxAnswers", "#fxGuess", "#fxQueueBar", "#fxReacts",
     "#fxReveal", "#fxChamp", "#fxLobbyUI", "#fxComments", "#fxCommentBar", "#fxStatus",
     "#fx18DiffBadge", "#fx18RoundCard", "#fx18Vs"]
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
      bubbleEl.classList.remove("fx18-bubble-q");
      bubbleEl.classList.toggle("on", !!bubble);
    };
    /* lobby preview speaks the current host line (welcome/ready/lobby) */
    const hl = helpers.hostLine ? helpers.hostLine() : null;
    const previewLine = hl && hl.text &&
      ["welcome", "welcomeWatch", "ready", "lobby", "queue"].includes(hl.kind)
      ? hl.text : "ပြိုင်ပွဲဝင်များ အသင့်ပါ!";
    shot("scale(1) translate(0,0)", "idle", "");
    previewTimers = [
      setTimeout(() => shot("scale(1.55) translate(0,10%)", "wave", "မင်္ဂလာပါ ရှင်!"), 1500),
      setTimeout(() => shot("scale(1.06) translate(0,1%)", "talk", previewLine), 3900),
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
      root.classList.remove("spec", "is-duel", "is-revive", "is-champion",
        "diff-easy", "diff-medium", "diff-hard", "diff-final");
      clearTimeout(hostTimer); clearTimeout(roundCardTimer);
      if (prizeRaf) { cancelAnimationFrame(prizeRaf); prizeRaf = null; }
      ["#fx18DiffBadge", "#fx18RoundCard", "#fx18Vs"].forEach(s => { q(s).style.display = "none"; });
      roundCardKey = "";
      closeExitConfirm();
      resetComments();
      const input = q("#fxCommentInput");
      if (input) input.blur();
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

  window.SQWorld = { update, playPreview, hide, setTimer, build, requestExit, resetComments };
})();
