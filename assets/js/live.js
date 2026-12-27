"use strict";
/* ရွှေဉာဏ်စမ်း Phase ၂ — Live survival show client
   - LIVE_WS_URL ရှိရင် တကယ့် online (Cloudflare Worker + Durable Object)
   - မရှိရင် "အစမ်းပွဲ (bot များ)" demo — online အတု လုံးဝ မလုပ်ပါ
   Server protocol နှင့် demo နှစ်ခုစလုံး message ပုံစံ တူညီစွာ သုံးသည်။ */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const SQ = window.SQ;
  const mm = SQ.mm, mmNum = SQ.mmNum;
  const ONLINE_URL = (window.SQ_CONFIG && SQ_CONFIG.LIVE_WS_URL || "").trim();
  const ENTRY_FEE = 100;

  const V = {
    active: false, mode: ONLINE_URL ? "online" : "demo", intent: "play",
    role: "spectator", phase: "idle", players: [], queuePos: null, queueLength: 0,
    watching: 0, round: 0, prize: 5000, entryFee: ENTRY_FEE, aliveCount: 0,
    question: null, myChoice: null, positions: {}, reveal: null,
    guess: { pctLeft: 50, pctRight: 50, total: 0 }, myGuess: null,
    chat: [], reactions: { clap: 0, heart: 0, wow: 0, laugh: 0 },
    champion: null, phaseEndsAt: null, myId: null, matchId: 0,
    enteredMatch: null, hostEnteredFor: null, connected: false,
    everConnected: false, connFailed: false,
    revealAt: 0, regroup: false,
    /* v18 live-show drama state */
    duel: false, roundIntroAt: 0, roundIntroRound: 0,
    /* v27 private room / 1v1 */
    room: { code: null, private: false, mode: "survival", botsFill: true, hostId: null, isHost: false },
    scores: {}, answeredIds: [], totalRounds: null,
    hostLine: { text: "", kind: "", at: 0 }, lastWarnRound: 0
  };
  let ws = null, wsRetry = 0, wsRetryTimer = null, demo = null, tickId = null, lastChatSent = 0;
  let stageLoading = false;
  function applyStageBg() {
    if (!window.SQ_STAGE) return;
    const root = document.documentElement.style;
    root.setProperty("--studio-bg", `url("${SQ_STAGE.studio}")`);
    root.setProperty("--lobby-bg", `url("${SQ_STAGE.lobby}")`);
    const st = $("#lvStage"); if (st) st.classList.add("lobby-bg");
    const box = $("#lvStageBox"); if (box) box.classList.add("studio-bg");
    const ar = $("#lvArena"); if (ar) ar.classList.add("studio-bg");
  }
  function loadStage() {
    if (window.SQ_STAGE) { applyStageBg(); return; }
    if (stageLoading) return; stageLoading = true;
    const sc = document.createElement("script");
    sc.src = "assets/js/stage.js?v=36";
    sc.onload = () => { applyStageBg(); if (V.active) render(); };
    document.head.appendChild(sc);
  }

  /* v18 host speech: varied Burmese lines per phase (host has NO person
     name — never add one). Question/reveal lines rotate by round. */
  const HOST_LINES = {
    welcome: [
      "ကြိုဆိုပါတယ်။ ကစားသူတွေ စုလာရင် ပွဲ စပါမယ်။",
      "မင်္ဂလာပါ။ ရှင်သန်ဉာဏ်စမ်း Live Show ကို ကြိုဆိုပါတယ်။",
      "ပွဲစင်ပေါ် တက်ဖို့ အဆင်သင့်ဖြစ်ကြပြီလား။"
    ],
    welcomeWatch: [
      "ကြည့်သူအဖြစ် ကြိုဆိုပါတယ်။ ပွဲကို ကြည့်ပြီး အဖြေ ခန့်မှန်းကစားပါ။",
      "ကြည့်ရှုသူများ ကြိုဆိုပါတယ်။ ဘယ်သူ ချန်ပီယံ ဖြစ်မလဲ ခန့်မှန်းကြည့်ပါ။"
    ],
    ready: [
      "ကစားသူတွေ စင်ပေါ် တက်လာကြပါပြီ။ အဆင်သင့်ဖြစ်ရင် ခလုတ် နှိပ်ပါ။",
      "နေရာယူပြီးရင် အဆင်သင့်ခလုတ် နှိပ်လိုက်ပါ။",
      "ပွဲစဖို့ အသင့်ဖြစ်ကြောင်း အတည်ပြုပေးပါ။"
    ],
    lobby: [
      "ပွဲ စတော့မယ်။ ဝင်ကြေး ◉ ၁၀၀၊ နောက်ဆုံးကျန်သူ ဆုအကုန် ရမယ်။",
      "မီးတွေ မှိန်သွားပြီ… ပွဲ စတော့မယ်။ အားလုံး အဆင်သင့်လား။",
      "ဆုကြေးအကုန် တစ်ယောက်တည်း ရမယ့်ပွဲ စပါတော့မယ်။"
    ],
    question: [
      "မေးခွန်း လာပါပြီ။ မှန်တယ်ထင်တဲ့ဘက်ကို ရွေးပါ။",
      "စဉ်းစားပြီး ဘက်ရွေးပါ။ ပိတ်ချိန်မတိုင်ခင် ပြောင်းနိုင်ပါတယ်။",
      "ဒီအကျော့ ဘယ်ဘက်က အမှန်ဖြစ်မလဲ။",
      "အဖြေမှန်တဲ့ဘက်မှာ ရပ်နိုင်မှ ဆက်ကျန်ပါမယ်။"
    ],
    duel: [
      "နောက်ဆုံး နှစ်ယောက်ပဲ ကျန်ပါပြီ။ တစ်ယောက်တည်း ချန်ပီယံ ဖြစ်ပါမယ်။",
      "အဆုံးအဖြတ် အကျော့ ရောက်လာပါပြီ။ သေချာ စဉ်းစားပါ။",
      "နှစ်ယောက်တည်း ကျန်တဲ့ အဆုံးသတ်ပွဲ စပါပြီ။"
    ],
    lastSeconds: [
      "အချိန် ကုန်တော့မယ်။ မြန်မြန် ရွေးပါ။",
      "နောက်ဆုံး စက္ကန့်တွေပါ။ ဘက်ရွေးပြီးပြီလား။",
      "ပိတ်တော့မယ်… အခုပဲ ဆုံးဖြတ်ပါ။"
    ],
    revealCorrect: [
      "အဖြေမှန် ပေါ်လာပါပြီ။ မှန်တဲ့ဘက်က ဆက်ကျန်ပါမယ်။",
      "မှန်တဲ့သူတွေ ကျန်ခဲ့ပြီး မှားတဲ့ဘက် ထွက်ရပါမယ်။",
      "ဒီအကျော့လည်း ရှင်သန်နိုင်သူတွေ ကျန်ခဲ့ပါပြီ။",
      "အဖြေမှန်ကို ရွေးနိုင်သူတွေ နောက်အကျော့ ဆက်သွားပါမယ်။"
    ],
    eliminatedMe: [
      "ထွက်လိုက်ရပါပြီ။ ကြည့်သူအဖြစ် ဆက်ကြည့်ပြီး ခန့်မှန်းကစားနိုင်ပါတယ်။",
      "ဒီပွဲတော့ ဒီမှာတင် ရပ်သွားပါပြီ။ နောက်ပွဲ ပြန်ကြိုးစားပါ။",
      "ကံမကောင်းပါဘူး။ ကြည့်သူအဖြစ် အားပေးဆက်ကြည့်ပါ။"
    ],
    revive: [
      "အားလုံး မှားသွားပါတယ်။ မည်သူမျှ မထွက်ရဘဲ နောက်အကျော့ ဆက်ကစားပါမယ်။",
      "ဘယ်သူမှ အမှန် မရွေးနိုင်ခဲ့ပါ။ အားလုံး ပြန်ရှင်သန်ခွင့် ရပါပြီ။",
      "အံ့ဩစရာပဲ။ အားလုံးမှားလို့ မည်သူမျှ မထွက်ရပါ။"
    ],
    champion: [
      "ချန်ပီယံ ပေါ်ထွက်လာပါပြီ။ ဂုဏ်ယူပါတယ်။",
      "နောက်ဆုံးကျန်သူ ချန်ပီယံ ဖြစ်သွားပါပြီ။",
      "ဆုအကုန် ရသွားတဲ့ ချန်ပီယံကို ဂုဏ်ပြုလိုက်ပါ။"
    ],
    queue: [
      "တန်းစီနေပါတယ်။ ကိုယ့်အလှည့် ရောက်ရင် စင်ပေါ် တက်ရပါမယ်။",
      "အလှည့် စောင့်နေပါ။ နောက်ပွဲမှာ စင်ပေါ် တက်ရပါမယ်။"
    ]
  };
  const hostRot = {};
  function pickLine(kind, seed) {
    const arr = HOST_LINES[kind] || HOST_LINES.welcome;
    if (seed != null) return arr[Math.abs(seed) % arr.length];
    hostRot[kind] = (hostRot[kind] || 0) + 1;
    return arr[(hostRot[kind] - 1) % arr.length];
  }
  /* one host line feeds legacy speech DOM + stage bubble (helpers.hostLine).
     Stage syncs talk/celebrate seq from kind + freshness (at). */
  function setHostLine(kind, seed) {
    const text = pickLine(kind, seed);
    V.hostLine = { text, kind, at: Date.now() };
    setSpeech(text);
    hostPose(kind === "champion" || kind === "revealCorrect" ? "celebrate"
      : ["welcome", "welcomeWatch", "ready", "lobby"].includes(kind) ? "wave" : "talk");
    return text;
  }
  const DIFF_LABELS = { easy: "အလွယ်", medium: "အလယ်", hard: "အခက်", final: "နောက်ဆုံး" };
  function difficultyInfo() {
    const round = Math.max(V.round || 1, 1);
    if ((V.duel && ["question", "reveal"].includes(V.phase)) ||
        (V.phase === "question" && V.aliveCount === 2))
      return { key: "final", label: DIFF_LABELS.final, round, duel: true };
    let key = V.question && V.question.difficulty;
    if (!DIFF_LABELS[key] || key === "final")
      key = round <= 3 ? "easy" : round <= 6 ? "medium" : "hard";
    return { key, label: DIFF_LABELS[key], round, duel: false };
  }
  function hostPose(pose) {
    const src = window.SQ_IMG["host-" + pose];
    const a = $("#lvHostImg"), b = $("#lvHostImg2");
    [a, b].forEach(el => {
      if (!el) return;
      if (src) el.src = src;
      if (window.SQMotion && SQMotion.available("host")) {
        if (!SQMotion.mount(el, "host", pose, { then: pose === "celebrate" ? "idle" : null }))
          SQMotion.setSeq(el, pose, { then: pose === "celebrate" ? "idle" : null });
      }
    });
  }
  function setSpeech(text) {
    const a = $("#lvHostSpeech"), b = $("#lvSpeech2"), c = $("#lvBubble");
    if (a) a.textContent = text;
    if (b) b.textContent = text;
    if (c) c.textContent = text;
  }
  const bgm = () => window.SQBgm || null;
  const sfx = name => { const b = bgm(); if (b && b.sfx) b.sfx(name); };
  const haptic = pattern => {
    const st = SQ.state.feat && SQ.state.feat.settings;
    if (st && st.vibrate === false) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const champIsBot = () => !!(V.champion && (V.champion.winnerBot || (V.players || []).some(p => p.id === V.champion.winnerId && p.bot)));
  const charImg = id => (SQ.CHARACTERS.find(c => c.id === id) || SQ.CHARACTERS[0]).img;
  const me = () => V.players.find(p => p.id === V.myId) || null;
  const iAmAlive = () => { const m = me(); return !!(m && m.alive && V.role === "player"); };
  /* v17 comment overlay: one deduped stream feeds the 3-line social-style
     overlay. Server state (full chatLog at reveal) + chatBatch (held
     messages) can carry the same message twice — dedupe by identity. */
  let chatSeq = 0;
  const chatKey = m => [m.ts || "", m.from || "", m.char || "", m.text || ""].join("|");
  function normalizeChat(m) {
    if (!m) return null;
    const out = { from: m.from || "ကြည့်သူ", char: m.char || null,
      bot: !!m.bot, account: !!m.account,
      text: String(m.text || ""), ts: m.ts || (Date.now() + (++chatSeq)) };
    out.key = chatKey(out);
    return out.text ? out : null;
  }
  function addChat(m) {
    const msg = normalizeChat(m);
    if (!msg || V.chat.some(x => (x.key || chatKey(x)) === msg.key)) return;
    V.chat.push(msg);
    if (V.chat.length > 30) V.chat = V.chat.slice(-30);
  }
  function setChat(list) {
    const seen = new Set(), out = [];
    (list || []).forEach(m => {
      const msg = normalizeChat(m);
      if (msg && !seen.has(msg.key)) { seen.add(msg.key); out.push(msg); }
    });
    V.chat = out.slice(-30);
  }
  const canChatNow = () => !(V.phase === "question" && iAmAlive());

  /* ---------- coin effects ---------- */
  function applyEntry(msg) {
    const key = V.mode + "-" + msg.matchId;
    if (V.enteredMatch === key) return;
    V.enteredMatch = key;
    const S = SQ.state;
    if (S.coins >= msg.amount) {
      S.coins -= msg.amount; SQ.save(); SQ.renderAll();
      SQ.toast("ဝင်ကြေး ◉ " + mmNum(msg.amount) + " နှုတ်လိုက်ပါပြီ · ဆု ◉ " + mmNum(msg.prize));
    } else {
      SQ.toast("coin မလုံလောက်ပါ — နောက်ပွဲအတွက် coin စုထားပါ");
    }
  }
  function applyChampion(msg) {
    if (msg.winnerId && msg.winnerId === V.myId && V.championPaidFor !== V.mode + "-" + msg.matchId) {
      V.championPaidFor = V.mode + "-" + msg.matchId;
      const S = SQ.state;
      /* v36: account winner's prize is also credited server-side;
         the local add keeps the balance right and the server guard
         prevents any double credit on sync. */
      S.coins += msg.prize; S.xp += 50; S.games++;
      if (window.SQ_SAFETY) SQ_SAFETY.track("game_finish", "live");
      S.liveWins = (S.liveWins || 0) + 1;
      SQ.save(); SQ.renderAll();
      SQ.beep(1318, 0.35);
    }
  }

  /* ---------- message handling (server + demo တူညီ) ---------- */
  function handleMsg(msg) {
    if (!msg || !msg.type) return;
    switch (msg.type) {
      case "welcome":
        V.myId = msg.id; V.role = msg.role; V.connected = true; V.everConnected = true;
        if (msg.room) V.room = { ...V.room, ...msg.room };
        if (msg.token) try { localStorage.setItem("sq-live-token", msg.token); } catch (e) {}
        if (V.phase === "idle") setHostLine(msg.role === "queue" ? "queue" : "welcome");
        break;
      case "state":
        V.phase = msg.phase; V.players = msg.players || []; V.role = msg.role || V.role;
        V.queuePos = msg.queuePos; V.queueLength = msg.queueLength || 0;
        V.watching = msg.watching || 0; V.round = msg.round || 0;
        V.prize = msg.prize != null ? msg.prize : V.prize;
        V.entryFee = msg.entryFee != null ? msg.entryFee : ENTRY_FEE;
        V.aliveCount = msg.aliveCount || 0; V.phaseEndsAt = msg.phaseEndsAt;
        if (msg.duel != null) V.duel = !!msg.duel && ["question", "reveal"].includes(V.phase);
        if (msg.room) V.room = { ...V.room, ...msg.room };
        if (msg.scores) V.scores = msg.scores;
        if (msg.totalRounds) V.totalRounds = msg.totalRounds;
        V.matchId = msg.matchId || V.matchId;
        if (msg.question) { V.question = msg.question; }
        if (msg.myChoice != null) V.myChoice = msg.myChoice;
        if (msg.chat) setChat(msg.chat);
        if (msg.guess) V.guess = msg.guess;
        if (msg.championId) V.champion = { winnerId: msg.championId, winnerName: msg.champion, prize: V.prize };
        break;
      case "readyCheck":
        V.phase = "ready"; V.phaseEndsAt = msg.endsAt; setHostLine("ready");
        if (bgm()) bgm().lobbyGroove();
        break;
      case "lobby":
        V.phase = "lobby"; V.phaseEndsAt = msg.endsAt; V.prize = msg.prize;
        V.reveal = null; V.champion = null; V.myChoice = null; V.positions = {};
        V.duel = false; V.roundIntroAt = 0; V.roundIntroRound = 0;
        setHostLine("lobby"); spotlightEntrance();
        if (bgm()) bgm().lightsOutFanfare();
        SQ.go("lobby");
        break;
      case "entry": applyEntry(msg); break;
      case "question":
        V.phase = "question"; V.round = msg.round; V.phaseEndsAt = msg.endsAt;
        V.question = msg; V.myChoice = null; V.positions = {}; V.reveal = null;
        V.guess = { pctLeft: 50, pctRight: 50, total: 0 }; V.myGuess = null;
        V.reactions = { clap: 0, heart: 0, wow: 0, laugh: 0 };
        V.aliveCount = msg.aliveCount || V.aliveCount;
        V.duel = !!msg.duel || V.aliveCount === 2;
        if (msg.scores) V.scores = msg.scores;
        if (msg.totalRounds) V.totalRounds = msg.totalRounds;
        V.answeredIds = [];
        V.roundIntroAt = Date.now(); V.roundIntroRound = msg.round;
        V.lastWarnRound = 0;
        setHostLine(V.duel ? "duel" : "question", msg.round);
        V.regroup = false;
        sfx("whoosh");
        if (V.duel) setTimeout(() => sfx("drumroll"), 420 * speedScale());
        if (bgm()) { if (msg.round > 1) bgm().nextRound(); bgm().question(msg.durationMs || 10000); }
        SQ.go("live");
        break;
      case "positions": V.positions = msg.choices || {}; break;
      case "duelAnswered": V.answeredIds = msg.answered || []; break;
      case "myChoice": V.myChoice = msg.side; V.positions[V.myId] = msg.side; break;
      case "reveal":
        V.phase = "reveal"; V.reveal = msg; V.positions = msg.choices || V.positions;
        if (msg.guess) V.guess = msg.guess;
        if (msg.reactions) V.reactions = msg.reactions;
        V.aliveCount = msg.aliveCount != null ? msg.aliveCount : (msg.alive || []).length;
        if (msg.duel != null) V.duel = !!msg.duel;
        if (msg.scores) V.scores = msg.scores;
        if (msg.endsAt) V.phaseEndsAt = msg.endsAt;
        V.players.forEach(p => { p.alive = (msg.alive || []).includes(p.id); if ((msg.eliminated || []).includes(p.id)) p.eliminated = msg.round; });
        V.revealAt = Date.now(); V.regroup = false;
        const meOut = (msg.eliminated || []).includes(V.myId);
        if (bgm()) bgm().reveal({ wrongSide: !msg.revive, eliminated: meOut });
        setHostLine(msg.revive ? "revive" : meOut ? "eliminatedMe" : "revealCorrect", msg.round);
        if (msg.revive) { sfx("whoosh"); setTimeout(() => sfx("drumroll"), 380 * speedScale()); }
        else if (meOut) { sfx("wrong"); SQ.beep(220, 0.3); haptic([70, 40, 70]); }
        else if (V.room.mode === "duel" && V.myChoice != null) {
          if (V.myChoice === msg.correct) { sfx("correct"); SQ.beep(880, 0.18); haptic(35); }
          else { sfx("wrong"); SQ.beep(220, 0.25); haptic([70, 40, 70]); }
        }
        else if (iAmAlive()) { sfx("correct"); SQ.beep(880, 0.18); haptic(35); }
        break;
      case "champion":
        V.phase = "champion"; V.champion = msg; V.prize = msg.prize;
        if (msg.scores) V.scores = msg.scores;
        if (msg.winnerId === V.myId) haptic([40, 60, 40, 60, 120]);
        V.duel = false; setHostLine("champion", msg.matchId);
        if (bgm()) bgm().champion();
        applyChampion(msg); confetti();
        SQ.go("live");
        break;
      case "chat": addChat(msg); break;
      case "chatBatch": (msg.messages || []).forEach(addChat); break;
      case "guess": V.guess = msg; break;
      case "myGuess": V.myGuess = msg.side; break;
      case "reactions": V.reactions = msg.counts || V.reactions; break;
      case "refund":
        SQ.state.coins += msg.amount; SQ.save(); SQ.renderAll();
        SQ.toast(msg.reason === "championPrize"
          ? "ချန်ပီယံဆု ◉ " + mmNum(msg.amount) + " ရပါပြီ"
          : "ဝင်ကြေး ◉ " + mmNum(msg.amount) + " ပြန်ပေးလိုက်ပါပြီ");
        break;
      case "roomFull": SQ.toast(msg.message || "အခန်းပြည့်နေပါပြီ"); break;
      case "error": SQ.toast(msg.message || "အမှားတစ်ခု ဖြစ်သွားပါတယ်"); break;
      case "eliminated":
        V.players.forEach(p => { if (p.id === msg.id) { p.alive = false; p.eliminated = V.round; } });
        break;
    }
    render();
  }

  /* ---------- render ---------- */
  function spotlightEntrance() {
    const key = V.mode + "-" + V.matchId;
    if (V.hostEnteredFor === key) return;
    V.hostEnteredFor = key;
    const dark = $("#lvDark"), beam = $("#lvBeamC"), pool = $("#lvSpotPool"), sign = $("#lvSign");
    if (dark) dark.classList.add("on");
    if (beam) beam.classList.remove("on");
    if (pool) pool.classList.remove("on");
    if (sign) sign.classList.remove("on");
    setTimeout(() => {
      if (dark) dark.classList.remove("on");
      if (sign) sign.classList.add("on");
      if (beam) beam.classList.add("on");
      if (pool) pool.classList.add("on");
    }, 1150 * speedScale());
    setTimeout(() => { if (beam) beam.classList.remove("on"); }, 3600 * speedScale());
  }
  function speedScale() { return window.SQ_LIVE && SQ_LIVE.speed ? SQ_LIVE.speed : 1; }
  function confetti() {
    const box = $("#lvConfetti"); if (!box) return;
    box.innerHTML = "";
    const colors = ["#f6c453", "#e05a8a", "#2ee59d", "#9fe8dd", "#7b3fe4"];
    for (let i = 0; i < 36; i++) {
      const d = document.createElement("i");
      d.style.left = Math.random() * 100 + "%";
      d.style.background = colors[i % colors.length];
      d.style.animationDelay = (Math.random() * 0.7) + "s";
      box.appendChild(d);
    }
  }
  function cardHtml(p, i) {
    if (!p) return `<div class="lv-card empty"><div class="ph">?</div><div class="nm">နေရာလွတ်</div></div>`;
    const st = SQ.parsePoseCode(p.cosmetic);
    const ready = V.phase === "ready" ? p.ready : !p.eliminated;
    return `<div class="lv-card bg-${st.bg.id} f-${st.frame.id} ${p.id === V.myId ? "me" : ""}">
      <span class="${ready ? "ready" : "wait"}">${ready ? "✓" : "…"}</span>
      <div class="ph"><img src="${charImg(p.char)}" alt="" data-motion="${esc(p.char || "taikpon")}:${st.pose.seq}" data-motion-h="158"></div>
      <div class="nm">${esc(p.name)}${p.bot ? '<span class="bot-tag">BOT</span>' : ""}${p.id === V.myId ? " (ကျွန်တော်)" : ""}</div></div>`;
  }
  function renderLobby() {
    const tag = $("#lvModeTag");
    if (tag) tag.textContent = V.mode === "online" ? "Online အစစ်" : "အစမ်းပွဲ (bot များ)";
    const homeTag = $("#homeLiveTag");
    if (homeTag) homeTag.textContent = V.mode === "online" ? "Online" : "အစမ်းပွဲ";
    $("#lvLobbySub").textContent = (V.mode === "online" ? "Online ပွဲ" : "အစမ်းပွဲ (bot များ)") + " · ဆု ◉ " + mmNum(V.prize);
    $("#lvCoins").textContent = "◉ " + mmNum(SQ.state.coins);
    const seats = [];
    for (let i = 0; i < 10; i++) seats.push(V.players[i] || null);
    const countEl = $("#lvLobbyCount");
    if (countEl) countEl.textContent = V.players.length >= 10
      ? "လူပြည့်ပါပြီ · ၁၀/၁၀"
      : "စုနေပါတယ် · " + mm(V.players.length) + "/၁၀ (အနည်းဆုံး " + (V.room.private ? "၂" : "၆") + " ယောက်)";
    const big = $("#lvBigCount");
    if (big) big.textContent = V.players.length >= 10 ? "လူ ၁၀/၁၀ ပြည့်ပြီ" : "လူ " + mm(V.players.length) + "/၁၀";
    const door = $("#lvDoorLight");
    if (door) door.classList.toggle("on", V.players.length >= 10 || V.phase === "lobby");
    const seatKey = V.phase + "|" + seats.map(p => p ? p.id + p.char + (p.cosmetic || "") + (p.ready ? 1 : 0) + (p.eliminated ? 1 : 0) : "-").join(",");
    if (renderLobby._seatKey !== seatKey) {
      renderLobby._seatKey = seatKey;
      $("#lvCards").innerHTML = seats.map((p, i) => cardHtml(p, i)).join("");
      if (window.SQMotion) SQMotion.syncContainer($("#lvCards"));
    }
    const demoBtn = $("#lvDemoBtn");
    if (demoBtn) demoBtn.style.display = V.connFailed ? "block" : "none";
    const readyBtn = $("#lvReadyBtn");
    const showReady = !V.room.private && V.role === "player" && (V.phase === "ready" || V.phase === "idle") && !(me() && me().ready);
    readyBtn.style.display = showReady ? "block" : "none";
    $("#lvWatchBtn").textContent = V.role === "spectator" ? "ကစားသူအဖြစ် တန်းစီမယ်" : "ကြည့်သူအဖြစ် ကြည့်မယ်";
    $("#lvLeaveBtn").style.display = V.role === "spectator" ? "none" : "block";
    updateStatus();
  }
  function secondsLeft() {
    if (!V.phaseEndsAt) return null;
    return Math.max(0, Math.ceil((V.phaseEndsAt - Date.now()) / 1000 / speedScale()));
  }
  function updateStatus() {
    const el = $("#lvStatus"); if (!el) return;
    const sec = secondsLeft();
    let html = "";
    if (V.phase === "idle" && V.room.private) {
      html = (V.room.mode === "duel" ? "1v1 အခန်း" : "ကိုယ်ပိုင်အခန်း") +
        " · ကုဒ် <b>" + esc(V.room.code || "") + "</b><br>" +
        (V.room.isHost ? "သူငယ်ချင်းတွေ ဝင်လာရင် ပွဲစခလုတ် နှိပ်ပါ" : "Host ပွဲစရန် စောင့်နေပါတယ်") +
        " · ကစားသူ " + mm(V.players.length) + " ယောက်";
    } else if (V.phase === "idle" && V.connFailed) {
      html = "Server နဲ့ ချိတ်ဆက်လို့ မရပါ — internet စစ်ပါ။<br>အောက်က အစမ်းပွဲ (bot များ) ကို ကစားနိုင်ပါတယ်၊ သို့မဟုတ် တန်းစီက ထွက်ပြီး ထပ်ကြိုးစားပါ။";
    } else if (V.phase === "idle") {
      html = V.role === "queue"
        ? `တန်းစီနေပါတယ် · အဆင့် <b>${mm(V.queuePos || 1)}</b> / ${mm(V.queueLength)}`
        : `ကစားသူ <b>${mm(V.players.length)} / ၁၀</b> ယောက် စုနေပါတယ် (အနည်းဆုံး ၆ ယောက်)`;
    } else if (V.phase === "ready") {
      html = `အဆင်သင့်ဖြစ်ကြောင်း အတည်ပြုပါ<br><b>${mm(sec == null ? 15 : sec)} စက္ကန့်</b>`;
    } else if (V.phase === "lobby") {
      html = `ပွဲ စတော့မယ် · ဆု ◉ ${mmNum(V.prize)}<br><b>${mm(sec == null ? 8 : sec)} စက္ကန့်</b>`;
    } else if (V.phase === "champion") {
      html = `ချန်ပီယံ <b>${esc(V.champion ? V.champion.winnerName : "")}${champIsBot() ? '<span class="bot-tag">BOT</span>' : ""}</b> · နောက်ပွဲ မကြာမီ`;
    } else {
      html = `ပွဲ ကစားနေပါတယ် · အကျော့ <b>${mm(V.round)}</b> · ကျန်သူ ${mm(V.aliveCount)} ယောက်`;
    }
    if (V.mode === "demo") html += `<br><span class="demo-note">အစမ်းပွဲ (bot များ) — တကယ့် online မဟုတ်ပါ</span>`;
    el.innerHTML = html;
    const liveSub = $("#lvLiveSub");
    if (liveSub) liveSub.textContent = (V.mode === "online" ? "Online ပွဲ" : "အစမ်းပွဲ (bot များ)") +
      (V.role === "player" ? (iAmAlive() ? " · ကစားနေသည်" : " · ထွက်ပြီး ကြည့်နေသည်") : V.role === "queue" ? " · တန်းစီနေသည်" : " · ကြည့်ရှုနေသည်");
    $("#lvWatching").textContent = "ကြည့်သူ " + mmNum(V.watching);
  }
  function renderLive() {
    const q = V.question;
    if (q) {
      const cat = (window.SQ_CATEGORIES || []).find(c => c.id === q.category);
      $("#lvCat").textContent = (cat ? cat.label : q.category || "") + " · " + ((window.SQ_DIFFICULTY || {})[q.difficulty] || "");
      $("#lvQ").textContent = q.q;
      $("#lvLabL").textContent = "က · " + q.choices[0];
      $("#lvLabR").textContent = "ခ · " + q.choices[1];
      $("#lvSideL").textContent = "က · " + q.choices[0];
      $("#lvSideR").textContent = "ခ · " + q.choices[1];
    }
    $("#lvRound").textContent = "အကျော့ " + mm(Math.max(V.round, 1));
    $("#lvAlive").textContent = "ကျန်သူ " + mm(V.aliveCount) + " ယောက်";
    $("#lvPrize").textContent = "ဆု ◉ " + mmNum(V.prize);
    // plots + signal poles reveal coloring
    const zl = $("#lvZoneL"), zr = $("#lvZoneR");
    const revealed = !!(V.reveal && V.phase === "reveal" && !V.reveal.revive);
    zl.classList.toggle("correct", revealed && V.reveal.correct === 0);
    zr.classList.toggle("correct", revealed && V.reveal.correct === 1);
    zl.classList.toggle("wrong", revealed && V.reveal.correct === 1);
    zr.classList.toggle("wrong", revealed && V.reveal.correct === 0);
    zl.classList.toggle("chosen", V.myChoice === 0);
    zr.classList.toggle("chosen", V.myChoice === 1);
    const setPole = (id, state) => {
      const pole = $(id); if (!pole) return;
      pole.className = "lv-pole " + (id === "#lvPoleL" ? "l" : "r") +
        (state === "green" ? " glow-green" : state === "red" ? " glow-red" : "");
      pole.querySelector(".lv-lens.red").classList.toggle("on", state === "red");
      pole.querySelector(".lv-lens.amber").classList.toggle("on", state === "amber");
      pole.querySelector(".lv-lens.green").classList.toggle("on", state === "green");
    };
    if (revealed) {
      setPole("#lvPoleL", V.reveal.correct === 0 ? "green" : "red");
      setPole("#lvPoleR", V.reveal.correct === 1 ? "green" : "red");
    } else { setPole("#lvPoleL", "amber"); setPole("#lvPoleR", "amber"); }
    // host bubble never covers the question: only reveal/champion
    const bubble = $("#lvBubble");
    const showBubble = V.phase === "reveal" || V.phase === "champion";
    if (bubble) bubble.classList.toggle("on", showBubble);
    const speechBar = $("#lvSpeech2"); // same host line as the bubble — show once
    if (speechBar) speechBar.style.display = showBubble ? "none" : "block";
    // characters on sides
    const bySide = { "-1": [], "0": [], "1": [] };
    V.players.forEach(p => {
      const side = V.positions[p.id];
      /* duel choices are 0-3; legacy 2-zone arena only knows 0/1 */
      bySide[side === 0 || side === 1 ? String(side) : "-1"].push(p);
    });
    const arenaH = () => { const a = $("#lvArena"); return a ? a.clientHeight : 304; };
    const slot = (side, idx, total) => {
      // Yan staging: gathered ON red carpet center; chosen side = zone
      // flanking carpet (က left / ခ right). y from real arena height.
      const H = arenaH();
      if (side === -1) {
        const cols = Math.min(total, 5);
        const col = idx % 5, row = Math.floor(idx / 5);
        return { x: 50 + (col - (cols - 1) / 2) * 11, y: Math.round(H * (0.30 + row * 0.24)) };
      }
      const baseX = side === 0 ? 17 : 83;
      const cols = Math.min(total, 3);
      const col = idx % 3, row = Math.floor(idx / 3);
      return { x: baseX + (col - (cols - 1) / 2) * 10, y: Math.round(H * (0.34 + row * 0.20)) };
    };
    const placeOf = p => {
      const rawSide = V.positions[p.id];
      const side = rawSide === 0 || rawSide === 1 ? rawSide : null;
      const out = p.eliminated || !p.alive;
      if (V.regroup && V.phase === "reveal") {
        if (out) return { exit: true, s: { x: (side === 0 ? 6 : 94), y: Math.round(($("#lvArena") ? $("#lvArena").clientHeight : 304) * 0.98) } };
        const aliveList = V.players.filter(x => x.alive && !x.eliminated);
        return { exit: false, s: slot(-1, aliveList.indexOf(p), aliveList.length) };
      }
      const list = bySide[side == null ? "-1" : String(side)];
      return { exit: false, s: slot(side == null ? -1 : side, list.indexOf(p), list.length) };
    };
    let html = "";
    V.players.forEach(p => {
      const side = V.positions[p.id];
      const { exit, s } = placeOf(p);
      const out = p.eliminated || !p.alive;
      const seq = out ? "think"
        : V.phase === "reveal" && V.reveal && (V.reveal.revive || side === V.reveal.correct) ? "celebrate"
        : V.phase === "question" ? "think" : "idle";
      html += `<div class="p ${out ? "out" : ""} ${exit ? "exit" : ""} ${p.id === V.myId ? "me" : ""}" data-pid="${esc(p.id)}" style="transform:translate3d(${s.x}cqw,${s.y}px,0)">
        <img src="${charImg(p.char)}" alt="" data-motion="${esc(p.char || "taikpon")}:${seq}"><span class="nm">${esc(p.name)}${p.bot ? '<span class="bot-tag">BOT</span>' : ""}${out ? " · ထွက်" : ""}</span></div>`;
    });
    const arenaEl = $("#lvArena");
    if (arenaEl) arenaEl.classList.toggle("dense",
      Math.max(bySide["0"].length, bySide["1"].length) > 6);
    const charsKey = V.phase + "|" + V.round + "|" + (V.regroup ? "R" : "") + "|" +
      V.players.map(p => p.id + (p.alive ? 1 : 0)).join(",");
    if (renderLive._charsKey !== charsKey) {
      renderLive._charsKey = charsKey;
      $("#lvChars").innerHTML = html;
      if (window.SQMotion) SQMotion.syncContainer($("#lvChars"));
    } else {
      // နေရာသာ ရွှေ့ — motion frame မပြတ်စေရန် DOM မပြန်ဆောက်
      const els = $$("#lvChars .p");
      const byPid = {}; V.players.forEach(p => { byPid[p.id] = placeOf(p); });
      els.forEach(el => {
        const pl = byPid[el.dataset.pid];
        if (pl) {
          el.style.transform = `translate3d(${pl.s.x}cqw,${pl.s.y}px,0)`;
          el.classList.toggle("exit", !!pl.exit);
        }
      });
      if (window.SQMotion) SQMotion.syncContainer($("#lvChars"));
    }
    // side buttons
    const canChoose = V.phase === "question" && iAmAlive();
    $("#lvSides").style.display = V.phase === "champion" ? "none" : "flex";
    $("#lvSideL").disabled = !canChoose;
    $("#lvSideR").disabled = !canChoose;
    $("#lvSideL").classList.toggle("sel", V.myChoice === 0);
    $("#lvSideR").classList.toggle("sel", V.myChoice === 1);
    // reveal banner
    const rv = $("#lvReveal");
    if (V.reveal && V.phase === "reveal") {
      rv.style.display = "block";
      rv.innerHTML = V.reveal.revive
        ? "<b>အားလုံး မှားသွားပါတယ်</b> · မည်သူမျှ မထွက်ရပါ — revive round ဆက်ကစားပါမယ်"
        : `<b>✓ အဖြေမှန် · ${V.reveal.correct === 0 ? "က" : "ခ"} ဘက်</b> · ထွက်သူ ${mm((V.reveal.eliminated || []).length)} ယောက် · ကျန်သူ ${mm(V.aliveCount)} ယောက်` +
          (V.reveal.explanation ? `<br><span>${esc(V.reveal.explanation)}</span>` : "");
    } else rv.style.display = "none";
    // champion panel
    const champ = $("#lvChamp");
    if (V.phase === "champion" && V.champion) {
      champ.style.display = "block";
      const winner = V.players.find(p => p.id === V.champion.winnerId);
      if (winner) {
        $("#lvChampImg").src = charImg(winner.char);
        if (window.SQMotion && SQMotion.available(winner.char || "taikpon")) {
          if (!SQMotion.mount($("#lvChampImg"), winner.char || "taikpon", "celebrate", { then: "idle" }))
            SQMotion.setChar($("#lvChampImg"), winner.char || "taikpon", "celebrate");
        }
      }
      $("#lvChampName").innerHTML = esc(V.champion.winnerName || "ချန်ပီယံ") + (champIsBot() ? '<span class="bot-tag">BOT</span>' : "") + (V.champion.winnerId === V.myId ? " — ကျွန်တော် ချန်ပီယံ" : " ချန်ပီယံ");
      $("#lvChampSub").textContent = "ဆု ◉ " + mmNum(V.champion.prize) + " · အကျော့ " + mm(V.round) + " ခုအပြီး";
    } else champ.style.display = "none";
    // spectator vs player panels (anti-cheat UI)
    const showSpec = !iAmAlive() || V.phase === "reveal" || V.phase === "champion";
    $("#lvSpecPanel").style.display = showSpec ? "block" : "none";
    $("#lvPlayerNote").style.display = showSpec ? "none" : "block";
    // poll
    const g = V.guess || { pctLeft: 50, pctRight: 50, total: 0 };
    $("#lvPollL").style.width = g.pctLeft + "%";
    $("#lvPollR").style.width = g.pctRight + "%";
    $("#lvPollL").textContent = "က · " + mm(g.pctLeft) + "%";
    $("#lvPollR").textContent = "ခ · " + mm(g.pctRight) + "%";
    $("#lvGuessTotal").textContent = g.total ? "(ခန့်မှန်းသူ " + mmNum(g.total) + " ယောက်)" : "";
    $("#lvGuessL").disabled = V.phase !== "question" || iAmAlive();
    $("#lvGuessR").disabled = V.phase !== "question" || iAmAlive();
    $("#lvGuessL").classList.toggle("sel", V.myGuess === 0);
    $("#lvGuessR").classList.toggle("sel", V.myGuess === 1);
    // reactions
    $("#lvReactClap").textContent = mmNum(V.reactions.clap || 0);
    $("#lvReactHeart").textContent = mmNum(V.reactions.heart || 0);
    $("#lvReactWow").textContent = mmNum(V.reactions.wow || 0);
    $("#lvReactLaugh").textContent = mmNum(V.reactions.laugh || 0);
    // chat
    const chatEl = $("#lvChat");
    chatEl.innerHTML = (V.mode === "demo" ? `<div class="sys">အစမ်းပွဲ chat (bot များ)</div>` : `<div class="sys">Room chat</div>`) +
      V.chat.map(m => `<div><b>${esc(m.from)}</b> · ${esc(m.text)}</div>`).join("");
    chatEl.scrollTop = chatEl.scrollHeight;
    updateStatus();
  }
  /* v18 champion share: native share sheet, clipboard fallback + toast */
  function shareChampion() {
    const c = V.champion;
    if (!c) return;
    const mine = c.winnerId === V.myId;
    const prize = c.prize > 0 ? " ဆု ◉ " + mmNum(c.prize) : "";
    const text = mine
      ? "ရွှေဉာဏ်စမ်း Live Show မှာ ကျွန်တော် ချန်ပီယံ ဖြစ်ပြီး" + prize + " ရခဲ့ပါတယ်။"
      : "ရွှေဉာဏ်စမ်း Live Show ချန်ပီယံ " + (c.winnerName || "") + prize + " ရသွားပါပြီ။";
    const url = location.href.split("#")[0];
    const copyFallback = () => {
      const full = text + " " + url;
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(full)
          .then(() => SQ.toast("မျှဝေရန် စာသား ကူးယူပြီးပါပြီ"))
          .catch(() => SQ.toast(text));
      else SQ.toast(text);
    };
    if (navigator.share) {
      navigator.share({ title: "ရွှေဉာဏ်စမ်း Live Show", text, url })
        .catch(e => { if (!e || e.name !== "AbortError") copyFallback(); });
    } else copyFallback();
  }
  function worldHelpers() {
    return {
      charImg, mm, mmNum, iAmAlive, isMe: p => !!p && p.id === V.myId,
      qCat: q => { const c = (window.SQ_CATEGORIES || []).find(x => x.id === q.category);
        return (c ? c.label : q.category || "") + " · " + ((window.SQ_DIFFICULTY || {})[q.difficulty] || ""); },
      statusHtml: () => $("#lvStatus") ? $("#lvStatus").innerHTML : "",
      /* one-line status for the TV overlay — never wraps over the buttons */
      statusLine: () => {
        const sec = secondsLeft();
        let t;
        if (V.phase === "idle") t = V.role === "queue"
          ? "တန်းစီနေပါတယ် · အဆင့် " + mm(V.queuePos || 1) + " / " + mm(V.queueLength)
          : "ကစားသူ " + mm(V.players.length) + " / ၁၀ ယောက် စုနေပါတယ် (အနည်းဆုံး ၆ ယောက်)";
        else if (V.phase === "ready") t = "အဆင်သင့်ဖြစ်ကြောင်း အတည်ပြုပါ · " + mm(sec == null ? 15 : sec) + " စက္ကန့်";
        else if (V.phase === "lobby") t = "ပွဲ စတော့မယ် · ဆု ◉ " + mmNum(V.prize) + " · " + mm(sec == null ? 8 : sec) + " စက္ကန့်";
        else if (V.phase === "champion") t = "ချန်ပီယံ " + (V.champion ? V.champion.winnerName : "") + " · နောက်ပွဲ မကြာမီ";
        else t = "အကျော့ " + mm(Math.max(V.round, 1)) + " · ကျန်သူ " + mm(V.aliveCount) + " ယောက် · ဆု ◉ " + mmNum(V.prize);
        if (V.mode === "demo") t += " · အစမ်းပွဲ (bot)";
        return t;
      },
      showReady: () => !V.room.private && V.role === "player" && (V.phase === "ready" || V.phase === "idle") && !(me() && me().ready),
      ready: () => $("#lvReadyBtn").click(),
      watch: () => $("#lvWatchBtn").click(),
      leave: () => { if (window.SQWorld && SQWorld.requestExit) SQWorld.requestExit(); else exitLive(); },
      exitInfo: () => {
        if (V.role === "player" && iAmAlive() && ["lobby", "question", "reveal"].includes(V.phase))
          return { title: "ပွဲက ထွက်မှာ သေချာလား",
            body: "ထွက်လိုက်ရင် ရှုံးသူအဖြစ် သတ်မှတ်ခံရပြီး ဝင်ကြေး ◉ " + mmNum(V.entryFee || ENTRY_FEE) + " ပြန်မရပါ။",
            confirm: "ထွက်မယ်" };
        if (V.role === "queue")
          return { title: "တန်းစီက ထွက်မှာ သေချာလား",
            body: "တန်းစီအဆင့် ပျောက်သွားပါမယ်။ ဝင်ကြေး မနှုတ်ထားပါ။", confirm: "ထွက်မယ်" };
        if (V.role === "player" && ["idle", "ready"].includes(V.phase))
          return { title: "Live show က ထွက်မှာ သေချာလား",
            body: "ပွဲ မစသေးပါ။ ဝင်ကြေး မနှုတ်ထားပါ။", confirm: "ထွက်မယ်" };
        return { title: "Live show က ထွက်မှာ သေချာလား",
          body: "Live ပင်မသို့ ပြန်သွားပါမယ်။", confirm: "ထွက်မယ်" };
      },
      confirmExit: () => exitLive(),
      choose: side => { const b = side === 0 ? $("#lvSideL") : $("#lvSideR"); if (b && !b.disabled) b.click(); },
      revealHtml: () => $("#lvReveal") ? $("#lvReveal").innerHTML : "",
      champHtml: () => `<div class="fx18-rays" aria-hidden="true"></div>
        <div class="winname">${esc(V.champion.winnerName || "ချန်ပီယံ")}${champIsBot() ? '<span class="bot-tag">BOT</span>' : ""}${V.champion.winnerId === V.myId ? " — ကျွန်တော် ချန်ပီယံ" : " ချန်ပီယံ"}</div>
        <div class="winsub">ဆု ◉ <span id="fx18PrizeCount" data-prize="${V.champion.prize || 0}">၀</span> · အကျော့ ${mm(V.round)} ခုအပြီး</div>
        <button class="bigbtn gold" id="wAgain">နောက်ပွဲ တန်းစီမယ်</button>
        <button class="guestbtn fx18-sharebtn" id="wShare" type="button">မျှဝေမယ်</button>
        <button class="guestbtn" id="wHome">Live ပင်မသို့ ပြန်မယ်</button>`,
      again: () => { const b = $("#lvAgainBtn"); if (b) b.click(); },
      home: () => leaveLive(),
      mute: () => { const b = $("#lvMuteBtn"); if (b) b.click(); },
      muted: () => !SQ.state.sound,
      /* v17 social-style comment overlay data + input (no chat drawer) */
      chatMessages: () => V.chat,
      chatState: () => canChatNow()
        ? { canChat: true, note: "" }
        : { canChat: false, note: "အဖြေ ပိတ်ပြီးမှ comment တွေ ပြပါမယ်" },
      sendChat: text => sendChatText(text),
      avatarImg: charId => charId === "host"
        ? (window.SQ_IMG || {})["host-talk"]
        : (SQ.CHARACTERS.some(c => c.id === charId) ? charImg(charId) : null),
      /* v14 spectator broadcast view (watch-only): pure spectators, queued
         viewers and eliminated players share the same TV frame */
      isSpectator: () => V.role !== "player" ||
        !!(me() && !me().alive && ["question", "reveal", "champion"].includes(V.phase)),
      eliminated: () => !!(me() && !me().alive && V.role === "player"),
      queueInfo: () => ({ pos: V.queuePos, len: V.queueLength, role: V.role }),
      guessState: () => ({
        pctLeft: V.guess.pctLeft, pctRight: V.guess.pctRight, total: V.guess.total,
        myGuess: V.myGuess, canGuess: V.phase === "question" && !iAmAlive()
      }),
      guess: side => { const b = side === 0 ? $("#lvGuessL") : $("#lvGuessR"); if (b && !b.disabled) b.click(); },
      reactions: () => V.reactions,
      react: kind => { const b = $(`#lvReacts [data-react="${kind}"]`); if (b) b.click(); },
      joinQueue: () => enterLive("play"),
      chatCount: () => V.chat.length,
      secondsLeft,
      /* v27 private room host controls for stage-world lobby */
      roomInfo: () => V.room,
      startPrivate: () => {
        if (V.mode === "online") sendOnline({ type: "startPrivate" });
        else if (demo && demo.startPrivate) demo.startPrivate();
      },
      toggleBots: () => {
        const on = !V.room.botsFill;
        V.room.botsFill = on; render();
        if (V.mode === "online") sendOnline({ type: "setBots", on });
        else if (demo) demo.botsFill = on;
      },
      shareRoom: () => shareRoomLink(V.intent === "watch"),
      /* v18: host line / difficulty / champion share for stage-world */
      hostLine: () => V.hostLine,
      difficultyInfo,
      shareChampion
    };
  }
  function render() {
    renderLobby(); renderLive();
    /* v34: while server-unreachable, keep the stage overlay hidden so
       the lobby error state + demo button stay visible */
    if (V.active && V.connFailed && window.SQWorld && SQWorld.hide) SQWorld.hide();
    else if (V.active && window.SQWorld && window.SQ_STAGE) SQWorld.update(V, worldHelpers());
    renderDuel(); renderHostPanel();
  }
  /* ---------- v27 private-room host panel (legacy lobby DOM) ---------- */
  function roomLink(watch) {
    const u = new URL(location.href);
    u.search = "";
    u.searchParams.set("room", V.room.code || "");
    if (V.room.mode === "duel") u.searchParams.set("mode", "duel");
    if (watch) u.searchParams.set("watch", "1");
    u.hash = "";
    return u.toString();
  }
  function shareRoomLink(watch) {
    const link = roomLink(watch);
    const text = (V.room.mode === "duel" ? "ရွှေဉာဏ်စမ်း 1v1 ပြိုင်ပွဲ" : "ရွှေဉာဏ်စမ်း ကိုယ်ပိုင်အခန်း") +
      " ကုဒ် " + (V.room.code || "") + " — ဝင်ကစားပါ: " + link;
    if (navigator.share) navigator.share({ title: "ရွှေဉာဏ်စမ်း", text, url: link }).catch(() => {});
    else if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(() => SQ.toast("အခန်းလင့်ခ် ကူးယူပြီးပါပြီ")).catch(() => SQ.toast(link));
    else SQ.toast(link);
  }
  function renderHostPanel() {
    let el = $("#lvHostPanel");
    const show = V.active && V.room.private && ["idle", "ready", "champion"].includes(V.phase);
    if (!show) { if (el) el.style.display = "none"; return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "lvHostPanel"; el.className = "lv-hostpanel";
      const lobby = $("#s-lobby");
      if (lobby) lobby.appendChild(el);
    }
    el.style.display = "block";
    const canStart = V.room.isHost && V.phase !== "champion";
    el.innerHTML =
      `<div class="lv-roomcode">${V.room.mode === "duel" ? "1v1 အခန်း" : "ကိုယ်ပိုင်အခန်း"} · ကုဒ် <b>${esc(V.room.code || "")}</b></div>` +
      `<div class="lv-hostbtns">
         <button type="button" id="lvShareRoom">လင့်ခ် မျှဝေမယ်</button>
         <button type="button" id="lvShareWatch">ကြည့်သူလင့်ခ်</button>
         ${V.room.isHost ? `<button type="button" id="lvBotsToggle">Bot ဖြည့်: ${V.room.botsFill ? "ဖွင့်" : "ပိတ်"}</button>` : ""}
       </div>` +
      (canStart ? `<button type="button" class="bigbtn gold" id="lvStartPrivate">ပွဲ စမယ်</button>`
        : V.phase === "champion" ? `<div class="lv-hostwait">နောက်ပွဲအတွက် ပြင်ဆင်နေပါတယ်…</div>`
        : `<div class="lv-hostwait">Host ပွဲစရန် စောင့်နေပါတယ်…</div>`);
    const sh = $("#lvShareRoom"); if (sh) sh.onclick = () => shareRoomLink(false);
    const sw = $("#lvShareWatch"); if (sw) sw.onclick = () => shareRoomLink(true);
    const bt = $("#lvBotsToggle"); if (bt) bt.onclick = () => worldHelpers().toggleBots();
    const st = $("#lvStartPrivate"); if (st) st.onclick = () => worldHelpers().startPrivate();
  }
  /* ---------- v27 live 1v1 duel overlay ---------- */
  function renderDuel() {
    let el = $("#lvDuel");
    const show = V.active && V.room.mode === "duel";
    if (!show) { if (el) el.style.display = "none"; document.body.classList.remove("duel-on"); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "lvDuel"; el.className = "lv-duel";
      document.querySelector(".phone").appendChild(el);
    }
    document.body.classList.add("duel-on");
    el.style.display = "flex";
    const [p1, p2] = [V.players[0], V.players[1]];
    const card = (p, side) => {
      if (!p) return `<div class="duel-card empty"><div class="duel-av">?</div><b>ပြိုင်ဘက် စောင့်နေပါတယ်</b><span>ကုဒ် ${esc(V.room.code || "")} ပို့ပေးပါ</span></div>`;
      const answered = V.answeredIds.includes(p.id);
      return `<div class="duel-card ${p.id === V.myId ? "me" : ""}">
        <img class="duel-av" src="${charImg(p.char)}" alt="">
        <b>${esc(p.name)}${p.bot ? '<span class="bot-tag">BOT</span>' : ""}${p.id === V.myId ? " (ကျွန်တော်)" : ""}</b>
        <span class="duel-score">${mmNum(V.scores[p.id] || 0)} မှတ်</span>
        ${V.phase === "question" ? `<span class="duel-ans-state">${answered ? "ဖြေပြီးပြီ ✓" : "ဖြေနေသည်…"}</span>` : ""}
      </div>`;
    };
    let body = "";
    if (V.phase === "idle" || V.phase === "ready" || V.phase === "lobby") {
      body = `<div class="duel-wait">
        <p>${V.phase === "lobby" ? "ပွဲ စတော့မယ်…" : V.room.isHost
          ? "ပြိုင်ဘက် ဝင်လာရင် ပွဲစခလုတ် နှိပ်ပါ (bot ဖြည့်ဖွင့်ထားရင် တစ်ယောက်တည်းလည်း စလို့ရပါတယ်)"
          : "Host ပွဲစရန် စောင့်နေပါတယ်…"}</p>
        <div class="lv-hostbtns">
          <button type="button" id="duelShare">လင့်ခ် မျှဝေမယ်</button>
          ${V.room.isHost ? `<button type="button" id="duelBots">Bot ဖြည့်: ${V.room.botsFill ? "ဖွင့်" : "ပိတ်"}</button>` : ""}
        </div>
        ${V.room.isHost && V.phase !== "lobby" ? `<button type="button" class="bigbtn gold" id="duelStart">ပွဲ စမယ်</button>` : ""}
      </div>`;
    } else if (V.phase === "champion" && V.champion) {
      const c = V.champion;
      body = `<div class="duel-result">
        <div class="winname">${c.draw ? "သရေကျပါတယ်" : esc(c.winnerName || "") + (champIsBot() ? '<span class="bot-tag">BOT</span>' : "") + (c.winnerId === V.myId ? " — ကျွန်တော် အနိုင်ရ" : " အနိုင်ရ")}</div>
        <div class="winsub">${p1 ? esc(p1.name) + " " + mmNum(V.scores[p1.id] || 0) : ""} · ${p2 ? esc(p2.name) + " " + mmNum(V.scores[p2.id] || 0) : ""}</div>
        ${V.room.isHost ? `<button type="button" class="bigbtn gold" id="duelRematch">နောက်တစ်ပွဲ ထပ်ကစားမယ်</button>` : `<p>Host နောက်ပွဲ စရန် စောင့်ပါ…</p>`}
        <button type="button" class="guestbtn" id="duelHome">Live ပင်မသို့ ပြန်မယ်</button>
      </div>`;
    } else if (V.question) {
      const q = V.question;
      const revealed = V.phase === "reveal" && V.reveal;
      const can = V.phase === "question" && V.role === "player" && V.myChoice == null;
      body = `<div class="duel-q">
        <div class="duel-qmeta">မေးခွန်း ${mm(V.round)} / ${mm(V.totalRounds || 10)} · မြန်မြန်မှန်ရင် အမှတ်ပိုရမယ်</div>
        <div class="duel-qtext">${esc(q.q)}</div>
        <div class="lv-timerbar"><i id="duelTimerFill"></i></div>
        <div class="duel-choices">${q.choices.map((choice, i) => `
          <button type="button" class="duel-choice ${V.myChoice === i ? "sel" : ""} ${revealed && V.reveal.correct === i ? "correct" : ""} ${revealed && V.myChoice === i && V.reveal.correct !== i ? "wrong" : ""}"
            data-duel-choice="${i}" ${can ? "" : "disabled"}>
            <b>${["က", "ခ", "ဂ", "ဃ"][i]}</b><span>${esc(choice)}</span>${revealed && V.reveal.correct === i ? '<span class="ans-mark">✓</span>' : revealed && V.myChoice === i ? '<span class="ans-mark">✗</span>' : ""}</button>`).join("")}
        </div>
        ${revealed && V.reveal.explanation ? `<div class="duel-explain">${esc(V.reveal.explanation)}</div>` : ""}
        ${V.phase === "question" && V.myChoice != null ? `<div class="duel-explain">ဖြေပြီးပါပြီ — ပြိုင်ဘက် ဖြေရန် စောင့်ပါ</div>` : ""}
      </div>`;
    }
    const html = `<div class="duel-top">
        <button type="button" class="fx-exit" id="duelExit">✕<span>ထွက်မယ်</span></button>
        <span class="fx-live">LIVE</span><b>1v1 ပြိုင်ပွဲ</b>
        <span class="fx-pill">ကုဒ် ${esc(V.room.code || "")}</span>
      </div>
      <div class="duel-vs">${card(p1, 0)}<div class="duel-vs-badge">VS</div>${card(p2, 1)}</div>
      ${body}`;
    if (el.dataset.html !== html) {
      el.dataset.html = html;
      el.innerHTML = html;
      const ex = $("#duelExit"); if (ex) ex.onclick = () => exitLive();
      const sh = $("#duelShare"); if (sh) sh.onclick = () => shareRoomLink(false);
      const bt = $("#duelBots"); if (bt) bt.onclick = () => worldHelpers().toggleBots();
      const st = $("#duelStart"); if (st) st.onclick = () => worldHelpers().startPrivate();
      const rm = $("#duelRematch"); if (rm) rm.onclick = () => worldHelpers().startPrivate();
      const hm = $("#duelHome"); if (hm) hm.onclick = () => leaveLive();
      $$("[data-duel-choice]", el).forEach(b => b.onclick = () => choose(+b.dataset.duelChoice));
    }
  }
  window.addEventListener("resize", () => { if (V.active) renderLive(); });
  function tick() {
    if (!V.active) return;
    if (V.phase === "reveal" && !V.regroup && V.reveal &&
        Date.now() - V.revealAt > 1900 * speedScale()) {
      V.regroup = true; render(); /* revive အပါအဝင် platform သို့ ပြန်စုသည် (stage ပါဝင်သည်) */
    }
    /* v18 last-seconds host warning, once per round (tick sfx = bgm question) */
    if (V.phase === "question" && V.phaseEndsAt && V.lastWarnRound !== V.round) {
      const leftMs = V.phaseEndsAt - Date.now();
      if (leftMs > 0 && leftMs <= 3000 * speedScale()) {
        V.lastWarnRound = V.round;
        setHostLine("lastSeconds", V.round);
        render();
      }
    }
    updateStatus();
    const dtf = $("#duelTimerFill");
    if (dtf && V.phase === "question" && V.phaseEndsAt) {
      const total = (V.question && V.question.durationMs || 10000) * speedScale();
      dtf.style.transform = "scaleX(" + Math.max(0, Math.min(1, (V.phaseEndsAt - Date.now()) / total)) + ")";
    }
    const sec = secondsLeft();
    const num = $("#lvTimerNum"), fill = $("#lvTimerFill");
    if (window.SQWorld && V.phaseEndsAt) { const tot = V.phase === "question" ? 10000 : 8000; SQWorld.setTimer((V.phaseEndsAt - Date.now()) / tot); }
    if (V.phase === "question" && V.question) {
      const total = (V.question.durationMs || 10000) * speedScale();
      const leftMs = Math.max(0, (V.phaseEndsAt || 0) - Date.now());
      if (num) num.textContent = mm(sec == null ? 0 : sec) + " စက္ကန့်";
      if (fill) {
        fill.style.transform = "scaleX(" + Math.min(1, leftMs / total) + ")";
        fill.style.background = sec <= 3 ? "#f59e0b" : "linear-gradient(90deg,#f6c453,#e05a8a)";
      }
    } else if (num) {
      num.textContent = V.phase === "reveal" ? "အဖြေ ဖွင့်ပြနေသည်" : V.phase === "champion" ? "ပွဲပြီးပါပြီ" : "စောင့်ပါ";
      if (fill) fill.style.transform = "scaleX(0)";
    }
  }

  /* ---------- online adapter ---------- */
  function sendOnline(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
  function startOnline(intent) {
    const roomQ = V.room.private && V.room.code
      ? "?room=" + encodeURIComponent(V.room.code) +
        "&mode=" + encodeURIComponent(V.room.mode) +
        "&bots=" + (V.room.botsFill ? "1" : "0")
      : "";
    stopDemo();
    if (wsRetryTimer) { clearTimeout(wsRetryTimer); wsRetryTimer = null; }
    if (ws) { const old = ws; ws = null; try { old.close(); } catch (e) {} }
    const S = SQ.state;
    let token = null;
    try { token = localStorage.getItem("sq-live-token"); } catch (e) {}
    const sock = new WebSocket(ONLINE_URL + roomQ);
    ws = sock;
    sock.onopen = () => {
      if (ws !== sock) return;
      wsRetry = 0;
      const sess = window.SQ_ACCOUNT && SQ_ACCOUNT.session;
      sendOnline({ type: "join", name: S.name, char: S.character, cosmetic: SQ.poseCode(), token,
        spectate: intent === "watch",
        account: sess ? { name: sess.name, token: sess.token } : null,
        avatar: (S.avatar && S.avatar.version)
          ? { name: (sess && sess.name) || S.name, v: S.avatar.version } : null });
    };
    sock.onmessage = ev => { if (ws === sock) { try { handleMsg(JSON.parse(ev.data)); } catch (e) {} } };
    sock.onclose = () => {
      /* ကိုယ်တိုင်ပိတ်လိုက်တဲ့ socket အဟောင်းက အသစ်ကို လာပိတ်ပြီး
         reconnect အဆုံးမရှိ လည်မသွားစေရန် လက်ရှိ socket ဖြစ်မှသာ ပြန်ချိတ်သည် */
      if (ws !== sock) return;
      ws = null;
      V.connected = false;
      if (V.active && V.mode === "online" && !V.everConnected && wsRetry >= 2) {
        /* v34: server unreachable from the start — stop the endless
           retry loop, say so plainly, offer the bot demo instead. */
        V.connFailed = true;
        SQ.toast("Server နဲ့ ချိတ်မရပါ — အစမ်းပွဲ (bot) ကစားနိုင်ပါတယ်");
        /* drop the stage overlay so the lobby status + demo button
           underneath are actually visible/tappable */
        if (window.SQWorld && SQWorld.hide) SQWorld.hide();
        render();
        const db = $("#lvDemoBtn");
        if (db) db.scrollIntoView({ block: "center" });
        return;
      }
      if (V.active && V.mode === "online") {
        SQ.toast("ချိတ်ဆက်မှု ပြတ်သွားပါတယ် — ပြန်ချိတ်နေပါတယ်");
        wsRetry++;
        wsRetryTimer = setTimeout(() => {
          wsRetryTimer = null;
          if (V.active && V.mode === "online") startOnline(V.intent);
        }, Math.min(8000, 1000 * wsRetry));
      }
    };
    sock.onerror = () => { try { sock.close(); } catch (e) {} };
  }

  /* ---------- demo engine (bot များ) ---------- */
  const BOT_NAMES = ["အောင်လေး", "သီရိ", "ကိုဇော်", "မေသူ", "သူရ", "နန္ဒာ", "မင်းခန့်", "ဖြူဖြူ", "ကျော်စွာ", "စုစု"];
  const BOT_CHAT = [
    "ဒီအကျော့ ခက်တယ်", "က ဘက်က လူများတယ်", "ခ လို့ ထင်တယ်", "ချန်ပီယံ ဘယ်သူဖြစ်မလဲ",
    "နောက်ဆုံးအထိ ကျန်ပါစေ", "အဖြေမှန်ပါစေ", "ဒီမေးခွန်း သိတယ်", "စိတ်လှုပ်ရှားစရာပဲ",
    "ကျန်သူ နည်းလာပြီ", "အားပေးနေပါတယ်"
  ];
  function startDemo(intent) {
    stopDemo();
    if (V.room.mode === "duel") return startDemoDuel(intent);
    const S = SQ.state;
    const isPrivate = !!V.room.private;
    const speed = () => speedScale();
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(fn, ms * speed()); timers.push(id); return id; };
    const myId = "me";
    const botCount = isPrivate ? 3 : intent === "watch" ? 10 : 9;
    const bots = BOT_NAMES.slice(0, botCount).map((name, i) => ({
      id: "bot" + i, name, bot: true, char: SQ.CHARACTERS[(i + 1) % 6].id,
      cosmetic: "p" + (i % 3) + "f" + (i % 5) + "b" + (i % 4),
      ready: false, alive: true, connected: true, eliminated: null, skill: 0.5 + Math.random() * 0.3
    }));
    const mine = { id: myId, name: S.name, char: S.character, cosmetic: SQ.poseCode(), ready: false, alive: true, connected: true, eliminated: null };
    const players = intent === "watch" ? bots : [mine, ...bots];
    const D = {
      timers, players, alive: new Set(players.map(p => p.id)), round: 0, matchId: Date.now() % 100000,
      choices: {}, correct: 0, usedQ: new Set(), guessCounts: { 0: 0, 1: 0 }, myGuessSide: null, duel: false,
      stopped: false, chatTimer: null, heldChat: []
    };
    demo = D;
    V.myId = intent === "watch" ? null : myId;
    V.role = intent === "watch" ? "spectator" : "player";
    V.watching = isPrivate ? 2 : 23 + Math.floor(Math.random() * 30);
    setChat([{ from: "စနစ်", char: "host", text: "အစမ်းပွဲ (bot များ) စတင်ပါပြီ — တကယ့် online မဟုတ်ပါ" }]);
    const stateMsg = () => ({
      type: "state", phase: V.phase, round: D.round, matchId: D.matchId,
      players: D.players.map((p, i) => ({ ...p, seat: i + 1, alive: D.alive.has(p.id) })),
      role: V.role, watching: V.watching, queuePos: null, queueLength: 0,
      entryFee: isPrivate ? 0 : ENTRY_FEE, prize: isPrivate ? 0 : 500 * D.players.length,
      aliveCount: D.alive.size, room: V.room,
      duel: !!D.duel && ["question", "reveal"].includes(V.phase),
      difficulty: V.question ? V.question.difficulty : null,
      phaseEndsAt: V.phaseEndsAt,
      question: V.question, myChoice: V.myChoice,
      chat: V.chat, guess: V.guess
    });
    const pushState = () => handleMsg(stateMsg());
    D.pushState = pushState;

    D.botsFill = V.room.botsFill;
    D.startPrivate = () => {
      if (V.phase !== "idle" && V.phase !== "champion") return;
      if (D.botsFill) {
        while (D.players.length < 10) {
          const i = D.players.length;
          D.players.push({ id: "botx" + i, name: BOT_NAMES[i % BOT_NAMES.length] + (i >= 10 ? i : ""),
            bot: true, char: SQ.CHARACTERS[i % 6].id, cosmetic: "p0f0b0",
            ready: true, alive: true, connected: true, eliminated: null, skill: 0.6 });
        }
      }
      D.players.forEach(p => { p.ready = true; });
      startLobby();
    };
    if (isPrivate && intent === "play") {
      V.phase = "idle"; V.phaseEndsAt = null;
      V.room.isHost = true; V.room.hostId = myId;
      pushState(); render();
      return;
    }
    // ready phase
    V.phase = "ready"; V.phaseEndsAt = Date.now() + 15000 * speed();
    handleMsg({ type: "readyCheck", endsAt: V.phaseEndsAt, seconds: 15 });
    pushState();
    bots.forEach((b, i) => later(() => { b.ready = true; pushState(); maybeLobby(); }, 700 + i * 450));
    if (intent === "watch") later(maybeLobby, 5200);
    later(() => { // ready timeout
      if (D.stopped || V.phase !== "ready") return;
      if (intent === "play" && !mine.ready) {
        SQ.toast("အဆင်သင့် မနှိပ်လို့ ကြည့်သူအဖြစ် ပြောင်းလိုက်ပါတယ်");
        V.role = "spectator"; V.myId = null;
        D.players = bots.concat([{ ...mine, id: "bot9", name: "ကျော်စွာ" }]);
        D.alive = new Set(D.players.map(p => p.id));
      }
      startLobby();
    }, 15000);
    function maybeLobby() {
      if (D.stopped || V.phase !== "ready") return;
      if (D.players.every(p => p.ready)) startLobby();
    }
    D.myReady = () => { mine.ready = true; pushState(); maybeLobby(); };
    function startLobby() {
      if (D.stopped || V.phase === "lobby") return;
      V.phase = "lobby"; V.phaseEndsAt = Date.now() + 8000 * speed();
      D.alive = new Set(D.players.map(p => p.id));
      D.players.forEach(p => { p.alive = true; p.eliminated = null; p.ready = true; });
      if (intent === "play" && V.role === "player" && !isPrivate) {
        D.entryPaid = SQ.state.coins >= ENTRY_FEE;
        handleMsg({ type: "entry", matchId: D.matchId, amount: ENTRY_FEE, prize: 500 * D.players.length });
      }
      handleMsg({ type: "lobby", endsAt: V.phaseEndsAt, prize: isPrivate ? 0 : 500 * D.players.length, players: D.players.length });
      pushState();
      later(nextRound, 8000);
    }
    function pickQ() {
      const pool = D.round <= 3 ? ["easy", "medium"] : D.round <= 6 ? ["medium", "easy"] : ["hard", "medium"];
      let cand = window.SQ_QUESTIONS.filter(q => pool.includes(q.difficulty) && !D.usedQ.has(q.id));
      if (!cand.length) cand = window.SQ_QUESTIONS.filter(q => !D.usedQ.has(q.id));
      if (!cand.length) { D.usedQ.clear(); cand = window.SQ_QUESTIONS.slice(); }
      const q = cand[Math.floor(Math.random() * cand.length)];
      D.usedQ.add(q.id);
      const wrongs = q.choices.filter((c, i) => i !== q.answer);
      const wrong = wrongs[Math.floor(Math.random() * wrongs.length)];
      D.correct = Math.random() < 0.5 ? 0 : 1;
      const choices = D.correct === 0 ? [q.choices[q.answer], wrong] : [wrong, q.choices[q.answer]];
      return { q, choices };
    }
    function nextRound() {
      if (D.stopped) return;
      if (D.alive.size <= 1) return finish();
      D.round++;
      D.choices = {}; D.guessCounts = { 0: 0, 1: 0 }; D.myGuessSide = null;
      const { q, choices } = pickQ();
      const durationMs = D.round > 13 ? 5000 : D.round > 10 ? 7000 : 10000;
      D.duel = D.alive.size === 2;
      V.phaseEndsAt = Date.now() + durationMs * speed();
      handleMsg({
        type: "question", round: D.round, q: q.q, choices, category: q.category,
        difficulty: q.difficulty, endsAt: V.phaseEndsAt, durationMs,
        aliveCount: D.alive.size, duel: D.duel
      });
      D.currentQ = q;
      pushState();
      // bots choose staggered
      D.players.filter(p => p.id !== myId && D.alive.has(p.id)).forEach((b, i) => {
        later(() => {
          if (D.stopped || V.phase !== "question") return;
          let side;
          const rig = window.SQ_LIVE && SQ_LIVE.rig;
          if (rig === "win") side = 1 - D.correct;
          else if (rig === "lose") side = D.correct;
          else side = Math.random() < b.skill ? D.correct : 1 - D.correct;
          D.choices[b.id] = side;
          handleMsg({ type: "positions", choices: { ...D.choices } });
        }, 900 + i * 650 + Math.random() * 900);
      });
      // simulated spectator guesses + chat + reactions
      const guessTick = () => {
        if (D.stopped || V.phase !== "question") return;
        const n = 2 + Math.floor(Math.random() * 5);
        for (let i = 0; i < n; i++) D.guessCounts[Math.random() < 0.55 ? D.correct : 1 - D.correct]++;
        emitGuess();
        later(guessTick, 1000);
      };
      later(guessTick, 800);
      const chatTick = () => {
        if (D.stopped || !["question", "reveal"].includes(V.phase)) return;
        const bot = bots[Math.floor(Math.random() * bots.length)];
        const text = BOT_CHAT[Math.floor(Math.random() * BOT_CHAT.length)];
        const msg = { type: "chat", from: bot.name, char: bot.char, text, ts: Date.now(), bot: true };
        /* anti-cheat (online အတိုင်း): ကစားနေဆဲသူ question မှာ chat မမြင်ရ၊
           reveal ရောက်မှ ထိန်းထားတာတွေ တစ်ပြိုင်နက် ပြသည် */
        if (V.phase === "question" && intent === "play" && D.alive.has(myId)) D.heldChat.push(msg);
        else handleMsg(msg);
        if (Math.random() < 0.6) {
          const kinds = ["clap", "heart", "wow", "laugh"];
          V.reactions[kinds[Math.floor(Math.random() * 4)]] += 1 + Math.floor(Math.random() * 4);
          render();
        }
        later(chatTick, 2200 + Math.random() * 1800);
      };
      later(chatTick, 1400);
      later(lock, durationMs);
    }
    function emitGuess() {
      const l = D.guessCounts[0] + (D.myGuessSide === 0 ? 1 : 0);
      const r = D.guessCounts[1] + (D.myGuessSide === 1 ? 1 : 0);
      const total = l + r;
      handleMsg({ type: "guess", left: l, right: r, total, pctLeft: total ? Math.round(l / total * 100) : 50, pctRight: total ? 100 - Math.round(l / total * 100) : 50 });
    }
    D.emitGuess = emitGuess;
    function lock() {
      if (D.stopped || V.phase !== "question") return;
      const aliveBefore = D.alive.size;
      const aliveIds = [...D.alive];
      const right = aliveIds.filter(id => D.choices[id] === D.correct);
      const wrong = aliveIds.filter(id => D.choices[id] !== D.correct);
      let eliminated = [], revive = false;
      if (!right.length) revive = true;
      else {
        eliminated = wrong;
        wrong.forEach(id => {
          D.alive.delete(id);
          const p = D.players.find(x => x.id === id);
          if (p) { p.alive = false; p.eliminated = D.round; }
        });
      }
      const duel = aliveBefore <= 2;
      D.duel = duel;
      const revealMs = duel ? 6500 : 4500; /* worker CFG.duelRevealMs အတိုင်း */
      V.phaseEndsAt = Date.now() + revealMs * speed();
      handleMsg({
        type: "reveal", round: D.round, correct: D.correct,
        explanation: D.currentQ ? D.currentQ.explanation : "",
        eliminated, alive: [...D.alive], aliveCount: D.alive.size, revive, duel,
        endsAt: V.phaseEndsAt, durationMs: revealMs, choices: { ...D.choices },
        guess: V.guess, reactions: { ...V.reactions }
      });
      if (D.heldChat.length) {
        handleMsg({ type: "chatBatch", messages: D.heldChat });
        D.heldChat = [];
      }
      pushState();
      later(() => { if (D.alive.size <= 1) finish(); else nextRound(); }, revealMs);
    }
    function finish() {
      if (D.stopped) return;
      D.duel = false;
      const winnerId = [...D.alive][0] || null;
      const winner = D.players.find(p => p.id === winnerId);
      V.phaseEndsAt = Date.now() + 9000 * speed();
      handleMsg({
        type: "champion", matchId: D.matchId, winnerId,
        winnerName: winner ? winner.name : null, winnerChar: winner ? winner.char : null,
        winnerBot: winnerId !== myId,
        prize: !isPrivate && winnerId === myId ? 500 * D.players.length : 0, rounds: D.round
      });
      /* online နဲ့ တူညီစွာ — bot ချန်ပီယံဆိုရင် ဝင်ကြေး ပြန်ပေးသည် */
      if (winnerId !== myId && D.entryPaid) {
        D.entryPaid = false;
        handleMsg({ type: "refund", amount: ENTRY_FEE, reason: "botChampion" });
      }
      pushState();
    }
    D.choose = side => {
      if (V.phase !== "question" || !D.alive.has(myId)) return;
      D.choices[myId] = side;
      handleMsg({ type: "myChoice", side, round: D.round });
      handleMsg({ type: "positions", choices: { ...D.choices } });
    };
    D.guess = side => { D.myGuessSide = side; handleMsg({ type: "myGuess", side }); emitGuess(); };
    D.chat = text => handleMsg({ type: "chat", from: SQ.state.name, char: SQ.state.character, text, ts: Date.now() });
    D.react = kind => { V.reactions[kind]++; render(); };
    render();
  }
  /* v27 demo 1v1 (bot opponent) — same messages as server duel */
  function startDemoDuel(intent) {
    const S = SQ.state;
    const timers = [];
    const later = (fn, ms) => { const id = setTimeout(fn, ms * speedScale()); timers.push(id); return id; };
    const meP = { id: "me", name: S.name, char: S.character, cosmetic: SQ.poseCode(),
      ready: true, alive: true, connected: true, eliminated: null };
    const botP = { id: "bot0", name: "အောင်လေး", bot: true, char: "modern",
      cosmetic: "p0f0b0", ready: true, alive: true, connected: true, eliminated: null, skill: 0.62 };
    const players = intent === "watch" ? [botP, { ...meP, id: "bot1", name: "သီရိ", bot: true, char: "acheik" }] : [meP, botP];
    const D = { timers, players, round: 0, matchId: Date.now() % 100000, scores: {},
      choices: {}, answerAt: {}, usedQ: new Set(), stopped: false, botsFill: V.room.botsFill };
    players.forEach(p => { D.scores[p.id] = 0; });
    demo = D;
    V.myId = intent === "watch" ? null : "me";
    V.role = intent === "watch" ? "spectator" : "player";
    V.room.isHost = intent === "play"; V.room.hostId = "me";
    V.watching = 3; V.scores = { ...D.scores }; V.totalRounds = 10;
    setChat([{ from: "စနစ်", char: "host", text: "အစမ်း 1v1 (bot ပြိုင်ဘက်) — တကယ့် online မဟုတ်ပါ" }]);
    const pushState = () => handleMsg({ type: "state", phase: V.phase, round: D.round,
      matchId: D.matchId, players: players.map((p, i) => ({ ...p, seat: i + 1 })),
      role: V.role, watching: V.watching, entryFee: 0, prize: 0,
      aliveCount: 2, duel: true, room: V.room, scores: { ...D.scores },
      totalRounds: 10, phaseEndsAt: V.phaseEndsAt, question: V.question,
      myChoice: V.myChoice, chat: V.chat });
    D.pushState = pushState;
    V.phase = "idle"; V.phaseEndsAt = null;
    pushState(); render();
    function nextRound() {
      if (D.stopped) return;
      if (D.round >= 10) return finish();
      D.round++; D.choices = {}; D.answerAt = {};
      let cand = window.SQ_QUESTIONS.filter(q => !D.usedQ.has(q.id));
      if (!cand.length) { D.usedQ.clear(); cand = window.SQ_QUESTIONS.slice(); }
      const q = cand[Math.floor(Math.random() * cand.length)];
      D.usedQ.add(q.id); D.currentQ = q;
      const choices = q.choices.slice();
      D.correct = q.answer;
      V.phaseEndsAt = Date.now() + 10000 * speedScale();
      handleMsg({ type: "question", mode: "duel", round: D.round, totalRounds: 10,
        q: q.q, choices, category: q.category, difficulty: q.difficulty,
        endsAt: V.phaseEndsAt, durationMs: 10000, aliveCount: 2, duel: true,
        scores: { ...D.scores } });
      pushState();
      players.filter(p => p.bot).forEach(b => {
        later(() => {
          if (D.stopped || V.phase !== "question" || D.choices[b.id] != null) return;
          const wrongs = [0, 1, 2, 3].filter(x => x !== D.correct);
          answer(b.id, Math.random() < b.skill ? D.correct : wrongs[Math.floor(Math.random() * 3)]);
        }, 1800 + Math.random() * 4200);
      });
      D.lockTimer = later(lock, 10000);
    }
    function answer(id, side) {
      if (V.phase !== "question" || D.choices[id] != null) return;
      D.choices[id] = side; D.answerAt[id] = Date.now();
      if (id === "me") handleMsg({ type: "myChoice", side, round: D.round });
      handleMsg({ type: "duelAnswered", id, round: D.round, answered: Object.keys(D.choices) });
      if (players.every(p => D.choices[p.id] != null)) lock();
    }
    function lock() {
      if (D.stopped || V.phase !== "question") return;
      if (D.lockTimer) { clearTimeout(D.lockTimer); D.lockTimer = null; }
      const gained = {};
      players.forEach(p => {
        gained[p.id] = D.choices[p.id] === D.correct
          ? 100 + Math.round(50 * Math.max(0, V.phaseEndsAt - (D.answerAt[p.id] || V.phaseEndsAt)) / (10000 * speedScale()))
          : 0;
        D.scores[p.id] += gained[p.id];
      });
      V.phaseEndsAt = Date.now() + 3000 * speedScale();
      handleMsg({ type: "reveal", mode: "duel", round: D.round, totalRounds: 10,
        correct: D.correct, explanation: D.currentQ.explanation, eliminated: [],
        alive: players.map(p => p.id), aliveCount: 2, revive: false, duel: true,
        endsAt: V.phaseEndsAt, durationMs: 3000, choices: { ...D.choices },
        scores: { ...D.scores }, gained });
      pushState();
      later(() => { if (D.round >= 10) finish(); else nextRound(); }, 3000);
    }
    function finish() {
      if (D.stopped) return;
      const [a, b] = players;
      const draw = D.scores[a.id] === D.scores[b.id];
      const winner = draw ? null : D.scores[a.id] > D.scores[b.id] ? a : b;
      V.phaseEndsAt = Date.now() + 9000 * speedScale();
      handleMsg({ type: "champion", matchId: D.matchId, mode: "duel", draw,
        winnerId: winner ? winner.id : null, winnerName: winner ? winner.name : null,
        winnerChar: winner ? winner.char : null, winnerBot: !!(winner && winner.bot),
        prize: 0, rounds: D.round, scores: { ...D.scores } });
      pushState();
    }
    D.choose = side => answer("me", side);
    D.chat = text => handleMsg({ type: "chat", from: S.name, char: S.character, text, ts: Date.now() });
    D.react = kind => { V.reactions[kind]++; render(); };
    D.guess = () => {};
    D.startPrivate = () => {
      if (!["idle", "champion"].includes(V.phase)) return;
      D.round = 0; players.forEach(p => { D.scores[p.id] = 0; });
      V.scores = { ...D.scores }; V.champion = null;
      V.phase = "lobby"; V.phaseEndsAt = Date.now() + 3000 * speedScale();
      handleMsg({ type: "lobby", endsAt: V.phaseEndsAt, prize: 0, players: 2 });
      pushState();
      later(nextRound, 3000);
    };
    render();
  }
  function stopDemo() {
    if (demo) { demo.stopped = true; demo.timers.forEach(clearTimeout); demo = null; }
  }

  /* ---------- enter / leave ---------- */
  function enterLive(intent, opts) {
    intent = intent || "play";
    opts = opts || {};
    /* v34: every fresh entry retries the real server first, even if a
       previous entry fell back to the bot demo. */
    if (ONLINE_URL) V.mode = "online";
    V.everConnected = false; V.connFailed = false; wsRetry = 0;
    V.room = opts.room
      ? { code: String(opts.room).toUpperCase(), private: true,
          mode: opts.mode === "duel" ? "duel" : "survival",
          botsFill: opts.bots !== false, hostId: null, isHost: !!opts.create }
      : { code: null, private: false, mode: "survival", botsFill: true, hostId: null, isHost: false };
    V.scores = {}; V.answeredIds = []; V.totalRounds = V.room.mode === "duel" ? 10 : null;
    if (intent === "play" && !V.room.private && SQ.state.coins < ENTRY_FEE) {
      SQ.toast("ဝင်ကြေး ◉ ၁၀၀ အတွက် coin မလုံလောက်ပါ — Solo ကစားပြီး coin စုပါ၊ သို့မဟုတ် ကြည့်သူအဖြစ် ကြည့်ပါ");
      intent = "watch";
    }
    V.active = true; V.intent = intent;
    if (window.SQ_IMG_LOAD) SQ_IMG_LOAD("all");
    loadStage();
    if (bgm()) { bgm().unlock(); bgm().opening(); }
    V.phase = "idle"; V.players = []; V.question = null; V.reveal = null; V.champion = null;
    V.chat = []; V.myChoice = null; V.positions = {}; V.hostEnteredFor = null;
    V.duel = false; V.roundIntroAt = 0; V.roundIntroRound = 0; V.lastWarnRound = 0;
    if (window.SQWorld && SQWorld.resetComments) SQWorld.resetComments();
    setHostLine(intent === "watch" ? "welcomeWatch" : "welcome");
    SQ.go("lobby");
    if (V.mode === "online") startOnline(intent);
    else startDemo(intent);
    if (!V.room.private) playPreview();
    if (!tickId) tickId = setInterval(tick, 120);
    render();
  }
  let previewHandle = null;
  function playPreview() {
    const sampleNames = ["အောင်လေး", "သီရိ", "ကိုဇော်", "မေသူ", "သူရ", "နန္ဒာ", "မင်းခန့်", "ဖြူဖြူ", "ကျော်စွာ"];
    const players = V.players.length >= 6 ? V.players
      : [{ id: "me", name: SQ.state.name, char: SQ.state.character }].concat(
          sampleNames.map((name, i) => ({ id: "pv" + i, name, char: SQ.CHARACTERS[(i + 1) % 6].id })));
    const tryPlay = () => {
      if (!V.active) return;
      if (window.SQWorld && window.SQ_STAGE) SQWorld.playPreview(players, worldHelpers(), () => render());
      else setTimeout(tryPlay, 300);
    };
    tryPlay();
  }
  function leaveLive() {
    if (bgm()) bgm().stop();
    if (window.SQWorld) SQWorld.hide();
    V.active = false;
    stopDemo();
    if (wsRetryTimer) { clearTimeout(wsRetryTimer); wsRetryTimer = null; }
    if (ws) { const old = ws; ws = null; try { old.close(); } catch (e) {} }
    SQ.go("livehome");
  }
  /* v17 exit button: tell the server first (queue/seat/alive cleanup, no
     ghost), give the leave frame a beat to flush, then close + live-home. */
  let exiting = false;
  function exitLive() {
    if (exiting || !V.active) return;
    exiting = true;
    if (V.mode === "online" && ws && ws.readyState === 1) {
      sendOnline({ type: "leave" });
      setTimeout(() => { exiting = false; leaveLive(); }, 90);
    } else {
      exiting = false;
      leaveLive();
    }
  }

  /* ---------- v30 server room reservation ---------- */
  function roomApiBase() {
    if (window.__SQ_ACCOUNT_API) return window.__SQ_ACCOUNT_API;
    return ONLINE_URL ? ONLINE_URL.replace(/^ws/, "http").replace(/\/ws$/, "") : "";
  }
  async function roomApi(action, body) {
    const base = roomApiBase();
    if (!base) throw new Error("offline");
    const sess = window.SQ_ACCOUNT && SQ_ACCOUNT.session;
    const resp = await fetch(base + "/account/" + action, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign(
        { name: (sess && sess.name) || SQ.state.name,
          token: sess ? sess.token : undefined }, body || {})) });
    let data = {};
    try { data = await resp.json(); } catch (e) {}
    data._status = resp.status;
    return data;
  }
  async function reserveRoom(mode, bots) {
    if (V.mode !== "online") return { code: genRoomCode(), mode, bots: bots !== false, demo: true };
    const d = await roomApi("room-create", { mode, bots: bots !== false });
    if (!d.ok || !d.code) throw new Error(d.error || "room_create_failed");
    return d;
  }
  async function lookupRoom(code) {
    if (V.mode !== "online") return { code, mode: "survival", bots: true, demo: true };
    const d = await roomApi("room-lookup", { code });
    if (!d.ok || !d.code) throw new Error(d.error || "room_not_found");
    return d;
  }
  async function createReservedRoom(mode, bots) {
    const r = await reserveRoom(mode, bots);
    enterLive("play", { room: r.code, mode: r.mode, bots: r.bots, create: true });
    return r;
  }
  async function joinReservedRoom(code, watch) {
    const r = await lookupRoom(code);
    enterLive(watch ? "watch" : "play", { room: r.code, mode: r.mode, bots: r.bots });
    return r;
  }

  /* ---------- UI wiring ---------- */
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-live]");
    if (b) { e.preventDefault(); enterLive(b.dataset.live); }
  });
  /* v27 live-home private room panel */
  let roomModeSel = "survival";
  $$("#roomModeChips [data-room-mode]").forEach(b => b.onclick = () => {
    roomModeSel = b.dataset.roomMode;
    $$("#roomModeChips [data-room-mode]").forEach(x => x.classList.toggle("sel", x === b));
  });
  const createBtn = $("#createRoomBtn");
  if (createBtn) createBtn.onclick = async () => {
    const bots = $("#roomBots") ? $("#roomBots").checked : true;
    createBtn.disabled = true;
    try { await createReservedRoom(roomModeSel, bots); }
    catch (e) { SQ.toast("အခန်း ဖွင့်လို့ မရပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ"); }
    createBtn.disabled = false;
  };
  const joinByCode = async watch => {
    const input = $("#joinRoomCode");
    const code = (input ? input.value : "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) { SQ.toast("အခန်းကုဒ် မှန်မှန်ကန်ကန် ရိုက်ပါ"); return; }
    try { await joinReservedRoom(code, watch); }
    catch (e) { SQ.toast(e && e.message === "room_not_found"
      ? "အခန်း မတွေ့ပါ — ကုဒ် မှန်မမှန် စစ်ပါ (သက်တမ်း ၆ နာရီ)"
      : "Server နဲ့ ချိတ်မရပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ"); }
  };
  const joinBtn = $("#joinRoomBtn"); if (joinBtn) joinBtn.onclick = () => joinByCode(false);
  const joinWatchBtn = $("#joinRoomWatchBtn"); if (joinWatchBtn) joinWatchBtn.onclick = () => joinByCode(true);
  $("#lvReadyBtn").onclick = () => {
    if (V.mode === "online") sendOnline({ type: "ready" });
    else if (demo && demo.myReady) demo.myReady();
    $("#lvReadyBtn").style.display = "none";
    SQ.beep(880, 0.12);
  };
  $("#lvWatchBtn").onclick = () => enterLive(V.role === "spectator" ? "play" : "watch");
  const demoBtnEl = $("#lvDemoBtn");
  if (demoBtnEl) demoBtnEl.onclick = () => {
    /* v34 offline fallback: clearly-labelled bot demo, never fake online */
    V.mode = "demo"; V.connFailed = false;
    if (wsRetryTimer) { clearTimeout(wsRetryTimer); wsRetryTimer = null; }
    if (ws) { const old = ws; ws = null; try { old.close(); } catch (e) {} }
    V.phase = "idle"; V.players = [];
    startDemo(V.intent);
    render();
  };
  $("#lvLeaveBtn").onclick = () => {
    if (window.SQWorld && SQWorld.requestExit) SQWorld.requestExit();
    else exitLive();
  };
  const choose = side => {
    if (V.phase !== "question" || !iAmAlive()) return;
    if (V.room.mode === "duel" && V.myChoice != null) return;
    if (V.mode === "online") sendOnline({ type: "choose", side });
    else if (demo) demo.choose(side);
    SQ.beep(660, 0.1);
  };
  $("#lvSideL").onclick = () => choose(0);
  $("#lvSideR").onclick = () => choose(1);
  $("#lvZoneL").onclick = () => choose(0);
  $("#lvZoneR").onclick = () => choose(1);
  const guess = side => {
    if (V.phase !== "question" || iAmAlive()) return;
    if (V.mode === "online") {
      /* optimistic poll update — server summary overwrites on broadcast,
         so the % never sits stuck at 50/50 after tapping */
      const g = { left: V.guess.left || 0, right: V.guess.right || 0 };
      if (V.myGuess === 0) g.left = Math.max(0, g.left - 1);
      if (V.myGuess === 1) g.right = Math.max(0, g.right - 1);
      if (side === 0) g.left++; else g.right++;
      const total = g.left + g.right;
      V.myGuess = side;
      V.guess = { ...g, total,
        pctLeft: total ? Math.round(g.left / total * 100) : 50,
        pctRight: total ? 100 - Math.round(g.left / total * 100) : 50 };
      render();
      sendOnline({ type: "guess", side });
    }
    else if (demo) demo.guess(side);
  };
  $("#lvGuessL").onclick = () => guess(0);
  $("#lvGuessR").onclick = () => guess(1);
  $$("#lvReacts [data-react]").forEach(b => b.onclick = () => {
    if (V.mode === "online") {
      V.reactions[b.dataset.react] = (V.reactions[b.dataset.react] || 0) + 1; /* optimistic count */
      render();
      sendOnline({ type: "react", kind: b.dataset.react });
    }
    else if (demo) demo.react(b.dataset.react);
  });
  function sendChatText(raw) {
    const text = String(raw || "").trim().slice(0, 120);
    if (!text) return false;
    if (!canChatNow()) { SQ.toast("ကစားနေဆဲမှာ comment ပို့လို့ မရပါ — အဖြေ ပိတ်ပြီးမှ ပို့ပါ"); return false; }
    const now = Date.now();
    if (now - lastChatSent < Math.max(300, 3000 * speedScale())) { SQ.toast("၃ စက္ကန့်တစ်စောင်သာ ပို့နိုင်ပါတယ်"); return false; }
    lastChatSent = now;
    if (V.mode === "online") sendOnline({ type: "chat", text });
    else if (demo) demo.chat(text);
    return true;
  }
  function sendChat() {
    const input = $("#lvChatInput");
    if (sendChatText(input.value)) input.value = "";
  }
  $("#lvChatSend").onclick = sendChat;
  $("#lvChatInput").addEventListener("keydown", e => { if (e.key === "Enter") sendChat(); });
  $("#lvAgainBtn").onclick = () => {
    if (V.room.private) { if (V.room.isHost) worldHelpers().startPrivate(); }
    else enterLive("play");
  };
  const muteBtn = $("#lvMuteBtn");
  if (muteBtn) muteBtn.onclick = () => {
    SQ.state.sound = !SQ.state.sound;
    if (SQ.state.feat && SQ.state.feat.settings) {
      SQ.state.feat.settings.music = SQ.state.sound;
      SQ.state.feat.settings.sfx = SQ.state.sound;
    }
    SQ.save(); SQ.renderAll();
    if (bgm()) {
      if (bgm().setMusicMuted) bgm().setMusicMuted(!SQ.state.sound);
      if (bgm().setSfxMuted) bgm().setSfxMuted(!SQ.state.sound);
      bgm().setMuted(!SQ.state.sound);
      if (SQ.state.sound) bgm().lobbyGroove();
    }
    SQ.toast(SQ.state.sound ? "အသံ ဖွင့်ထားပါပြီ" : "အသံ ပိတ်ထားပါပြီ");
  };

  const genRoomCode = () => {
    const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  };
  window.SQ_LIVE = {
    enter: enterLive, leave: leaveLive, exit: exitLive,
    createRoom: (mode, bots) => createReservedRoom(
      mode === "duel" ? "duel" : "survival", bots !== false),
    reserveRoom, lookupRoom,
    joinRoom: (code, mode, watch) => joinReservedRoom(
      String(code || "").trim().toUpperCase(), !!watch),
    genRoomCode,
    view: () => V, speed: 1, rig: null,
    debugCorrectSide: () => (demo ? demo.correct : null),
    onShow: name => {
      /* Live nav / deep link opens the live home first — joining the queue
         (and any entry fee) happens only from its queue button. */
      if ((name === "live" || name === "lobby") && !V.active) SQ.go("livehome");
      else if (name === "live" && V.active && ["idle", "ready", "lobby"].includes(V.phase)) SQ.go("lobby");
      else if ((name === "lobby" || name === "live") && V.active) render();
    },
    onRender: () => { if (V.active) { $("#lvCoins").textContent = "◉ " + mmNum(SQ.state.coins); } }
  };
  /* v27 deep link: ?room=CODE&mode=duel&watch=1 joins that private room */
  try {
    const params = new URLSearchParams(location.search);
    const roomCode = (params.get("room") || "").toUpperCase();
    if (/^[A-Z0-9]{4,8}$/.test(roomCode)) {
      setTimeout(async () => {
        if (V.active) return;
        try { await joinReservedRoom(roomCode, !!params.get("watch")); }
        catch (e) { SQ.toast("အခန်း မတွေ့ပါ — link သက်တမ်း ကုန်သွားနိုင်ပါတယ်"); }
      }, 900);
    }
  } catch (e) {}
  // home tag initial
  const homeTag = $("#homeLiveTag");
  if (homeTag) homeTag.textContent = V.mode === "online" ? "Online" : "အစမ်းပွဲ";
})();
