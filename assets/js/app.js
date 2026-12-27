"use strict";
/* ရွှေဉာဏ်စမ်း Phase ၁ — Solo + profile + ဆိုင် + နေ့စဉ်ဆု (offline, localStorage) */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const MM = "၀၁၂၃၄၅၆၇၈၉";
const mm = n => String(n).replace(/\d/g, d => MM[d]);
const mmNum = n => mm(Number(n).toLocaleString("en-US"));
const KEYS = ["က", "ခ", "ဂ", "ဃ"];
/* v32 launch: lightweight client error reporting. Max 5 reports per
   session, deduped, no name/PII — message/source/line/version only. */
(function () {
  const sent = new Set(); let count = 0;
  function report(message, source, line) {
    try {
      if (count >= 5) return;
      const key = String(message).slice(0, 120) + "|" + line;
      if (sent.has(key)) return;
      sent.add(key); count++;
      const cfg = window.SQ_CONFIG || {};
      const base = (cfg.LIVE_WS_URL || "").replace(/^ws/, "http").replace(/\/ws$/, "");
      if (!base) return;
      const ua = /Android/i.test(navigator.userAgent) ? "android"
        : /iPhone|iPad/i.test(navigator.userAgent) ? "ios" : "web";
      fetch(base + "/account/client-error", { method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: String(message || "").slice(0, 220),
          source: String(source || "").split("/").pop().slice(0, 80),
          line: line || 0, version: "v36", ua }) }).catch(() => {});
    } catch (e) { /* never break the game for telemetry */ }
  }
  window.addEventListener("error", e =>
    report(e.message, e.filename, e.lineno));
  window.addEventListener("unhandledrejection", e =>
    report("unhandled: " + ((e.reason && e.reason.message) || e.reason), "", 0));
})();

/* v30: contestant images lazy-load (images-chars.js); img is a getter
   so every existing .img use picks the data URI up once loaded. */
const CHARACTERS = [
  ["taikpon", "မောင်တိုက်ပုံ"], ["acheik", "မအချိတ်"], ["modern", "ကိုခေတ်မီ"],
  ["shan", "ရှမ်းမလေး"], ["golden", "မရွှေဝါ"], ["glasses", "ဦးမျက်မှန်"]
].map(([id, name]) => ({ id, name,
  get img() { return (window.SQ_IMG || {})["char-" + id] || ""; } }));
const COSMETICS = [
  { id: "frame-gold", name: "ရွှေရောင် profile frame", desc: "profile နဲ့ စင်မြင့်မှာ ရွှေဘောင် တောက်ပမည်", price: 400, kind: "frame-gold" },
  { id: "frame-jade", name: "ကျောက်စိမ်း profile frame", desc: "ကျောက်စိမ်းရောင် ဘောင် အလင်းဖြင့်", price: 400, kind: "frame-jade" },
  { id: "sparkle", name: "ကြယ်မှုန် စင်တက် effect", desc: "character ပတ်လည်မှာ ကြယ်မှုန်များ လင်းမည်", price: 600, kind: "sparkle" },
  { id: "podium-gold", name: "Podium ရွှေဘောင် အလှဆင်", desc: "Live စင်မြင့် podium ကို ရွှေဘောင်ဖြင့် အလှဆင်မည်", price: 500, kind: "frame-gold" },
  { id: "outfit-thingyan", name: "သင်္ကြန် ဝတ်စုံ အထူး", desc: "ရာသီအလိုက် ဝတ်စုံ — မကြာမီ ပုံအသစ် လာမည်", price: 800, kind: "sparkle", soon: true },
  { id: "victory-dance", name: "အောင်ပွဲခံ အက animation", desc: "နိုင်တဲ့အခါ အထူးအောင်ပွဲခံ လှုပ်ရှားမှု — မကြာမီ", price: 700, kind: "sparkle", soon: true }
];
/* Live Show profile pose ဆိုင် (live show အပြင် ဝယ်ရန်) — အလှအပအတွက်သာ */
const POSES = [
  { id: "wave", name: "လက်ဝှေ့ယမ်း", seq: "idle", price: 0 },
  { id: "celebrate", name: "အောင်ပွဲခံ", seq: "celebrate", price: 500 },
  { id: "think", name: "စဉ်းစား", seq: "think", price: 500 }
];
const POSE_FRAMES = [
  { id: "gold", name: "ရွှေဘောင်", price: 0 },
  { id: "teal", name: "ကျောက်စိမ်းဘောင်", price: 300 },
  { id: "pink", name: "ပန်းရောင်ဘောင်", price: 300 },
  { id: "violet", name: "ခရမ်းဘောင်", price: 400 },
  { id: "rainbow", name: "သက်တံ့ဘောင်", price: 800 }
];
const POSE_BGS = [
  { id: "indigo", name: "စင်မြင့် ခရမ်းပြာ", price: 0 },
  { id: "sunset", name: "နေဝင်ရောင်", price: 300 },
  { id: "jade", name: "ကျောက်စိမ်း ည", price: 300 },
  { id: "royal", name: "ရွှေနန်းတော်", price: 600 }
];
const DAILY_REWARDS = [100, 150, 200, 300, 400, 500, 1000];
/* Step 4: coin ထုပ်များကို pay-config.js မှ ယူသည် (server PAY_PACKS က အမှန်) */
const COIN_PACKS = (window.SQ_PAY && SQ_PAY.packs && SQ_PAY.packs.length)
  ? SQ_PAY.packs.map(p => ({ amt: p.amt, label: p.label, hot: !!p.hot,
      price: mmNum(p.priceKyat) + " ကျပ်" }))
  : [
  { amt: 500, label: "အစမ်းထုပ်", price: "၁,၀၀၀ ကျပ်", hot: false },
  { amt: 3000, label: "အရောင်းရဆုံး", price: "၅,၀၀၀ ကျပ်", hot: true },
  { amt: 8000, label: "အပို ၂၀% ပါ", price: "၁၀,၀၀၀ ကျပ်", hot: false },
  { amt: 20000, label: "အပို ၅၀% ပါ", price: "၂၀,၀၀၀ ကျပ်", hot: false }
];

function yangonToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Yangon", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function defaultState() {
  return {
    name: "ဧည့်သည်", guest: true, character: "taikpon",
    coins: 500, xp: 0, games: 0, correctTotal: 0, answeredTotal: 0, bestScore: 0,
    lifelines: { fifty: 1, time: 1 },
    ownedCosmetics: [], equippedCosmetic: null,
    ownedPoses: ["wave"], equippedPose: "wave",
    ownedFrames: ["gold"], equippedFrame: "gold",
    ownedBgs: ["indigo"], equippedBg: "indigo",
    daily: { lastClaim: null, streakDay: 0 },
    missions: { date: yangonToday(), games: 0, correct: 0, claimed: [] },
    reported: [], sound: true, notif: true,
    roomCode: "QZ-" + Math.floor(1000 + Math.random() * 9000)
  };
}
let S;
try { S = Object.assign(defaultState(), JSON.parse(localStorage.getItem("shwequiz-v1") || "{}")); }
catch (e) { S = defaultState(); }
S.lifelines = Object.assign({ fifty: 1, time: 1 }, S.lifelines);
if (!Array.isArray(S.ownedPoses) || !S.ownedPoses.length) S.ownedPoses = ["wave"];
if (!Array.isArray(S.ownedFrames) || !S.ownedFrames.length) S.ownedFrames = ["gold"];
if (!Array.isArray(S.ownedBgs) || !S.ownedBgs.length) S.ownedBgs = ["indigo"];
if (!POSES.some(x => x.id === S.equippedPose)) S.equippedPose = "wave";
if (!POSE_FRAMES.some(x => x.id === S.equippedFrame)) S.equippedFrame = "gold";
if (!POSE_BGS.some(x => x.id === S.equippedBg)) S.equippedBg = "indigo";
/* pose/frame/bg ကို server cosmetic field (30 chars) ထဲ compact code အဖြစ် ပို့သည် */
function poseCode() {
  const pi = Math.max(0, POSES.findIndex(x => x.id === S.equippedPose));
  const fi = Math.max(0, POSE_FRAMES.findIndex(x => x.id === S.equippedFrame));
  const bi = Math.max(0, POSE_BGS.findIndex(x => x.id === S.equippedBg));
  return "p" + pi + "f" + fi + "b" + bi;
}
function parsePoseCode(code) {
  const m = /^p(\d)f(\d)b(\d)$/.exec(String(code || ""));
  if (!m) return { pose: POSES[0], frame: POSE_FRAMES[0], bg: POSE_BGS[0] };
  return {
    pose: POSES[Math.min(+m[1], POSES.length - 1)],
    frame: POSE_FRAMES[Math.min(+m[2], POSE_FRAMES.length - 1)],
    bg: POSE_BGS[Math.min(+m[3], POSE_BGS.length - 1)]
  };
}
S.daily = Object.assign({ lastClaim: null, streakDay: 0 }, S.daily);
S.missions = Object.assign({ date: yangonToday(), games: 0, correct: 0, claimed: [] }, S.missions);
if (S.missions.date !== yangonToday()) S.missions = { date: yangonToday(), games: 0, correct: 0, claimed: [] };
/* ပျက်စီးနေသော သိမ်းထားချက်ကြောင့် app တစ်ခုလုံး ရပ်မသွားစေရန် စစ်ဆေးပြင်ဆင်သည် */
(function sanitizeState() {
  const num = (v, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : d; };
  S.coins = num(S.coins, 500); S.xp = num(S.xp, 0); S.games = num(S.games, 0);
  S.correctTotal = num(S.correctTotal, 0); S.answeredTotal = num(S.answeredTotal, 0);
  S.bestScore = num(S.bestScore, 0);
  S.lifelines.fifty = num(S.lifelines.fifty, 0); S.lifelines.time = num(S.lifelines.time, 0);
  if (typeof S.name !== "string" || !S.name.trim()) S.name = "ဧည့်သည်";
  S.name = S.name.slice(0, 24);
  if (typeof S.roomCode !== "string" || !/^QZ-\d{4}$/.test(S.roomCode))
    S.roomCode = "QZ-" + Math.floor(1000 + Math.random() * 9000);
  if (!CHARACTERS.some(c => c.id === S.character)) S.character = "taikpon";
  if (!Array.isArray(S.ownedCosmetics)) S.ownedCosmetics = [];
  S.ownedCosmetics = S.ownedCosmetics.filter(id => COSMETICS.some(c => c.id === id));
  if (!S.ownedCosmetics.includes(S.equippedCosmetic)) S.equippedCosmetic = null;
  if (!Array.isArray(S.reported)) S.reported = [];
  S.sound = S.sound !== false; S.notif = S.notif !== false; S.guest = !!S.guest;
  S.daily.streakDay = num(S.daily.streakDay, 0);
  if (typeof S.daily.lastClaim !== "string") S.daily.lastClaim = null;
  S.missions.games = num(S.missions.games, 0); S.missions.correct = num(S.missions.correct, 0);
  if (!Array.isArray(S.missions.claimed)) S.missions.claimed = [];
})();
function yangonYesterday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Yangon", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(Date.now() - 86400000));
}
/* ရက်လွဲသွားရင် streak ပျက်သည် · app ဖွင့်ထားဆဲ နေ့ပြောင်းသွားရင် missions အသစ်စသည် */
function ensureDay() {
  const today = yangonToday();
  if (S.daily.lastClaim && S.daily.lastClaim !== today && S.daily.lastClaim !== yangonYesterday())
    S.daily.streakDay = 0;
  if (S.missions.date !== today)
    S.missions = { date: today, games: 0, correct: 0, claimed: [] };
}
ensureDay();
function save() { try { localStorage.setItem("shwequiz-v1", JSON.stringify(S)); } catch (e) {} }
const level = () => Math.floor(S.xp / 500) + 1;
const tier = () => level() >= 10 ? "ရွှေတန်း" : level() >= 5 ? "ငွေတန်း" : "ကြေးတန်း";
const myChar = () => CHARACTERS.find(c => c.id === S.character) || CHARACTERS[0];

let toastTimer = null;
function toast(msg, kind) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show" + (kind ? " toast-" + kind : "");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
function haptic(pattern) {
  const st = S.feat && S.feat.settings;
  if (st && st.vibrate === false) return;
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
}
/* အသံအသေး (WebAudio) */
let audioCtx = null;
function beep(freq, dur) {
  if (!S.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; o.type = "sine";
    g.gain.setValueAtTime(0.12, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) {}
}

/* ---------- Screen လမ်းညွှန် ---------- */
const NAV_SCREENS = { home: "home", live: "live", livehome: "live", lobby: "live", friends: "friends", tour: "tour", profile: "profile" };
let current = "login";
function go(name) {
  current = name;
  /* v30 lazy images: contestants + host poses after login screen */
  if (name !== "login" && window.SQ_IMG_LOAD) SQ_IMG_LOAD("all");
  $$(".screen").forEach(s => s.classList.toggle("on", s.id === "s-" + name));
  $("#mainNav").style.display = ["login", "lobby", "live", "admin"].includes(name) ? "none" : "flex";
  $$("#mainNav button").forEach(b => b.classList.toggle("on", NAV_SCREENS[name] === b.dataset.nav));
  const scr = $("#s-" + name); if (scr) scr.scrollTop = 0;
  if (name !== "quiz") stopTimer();
  renderAll();
  if (window.SQ_LIVE && SQ_LIVE.onShow) SQ_LIVE.onShow(name);
}
document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]"); if (g) go(g.dataset.go);
  const n = e.target.closest("[data-nav]"); if (n) go(n.dataset.nav === "live" ? "livehome" : n.dataset.nav);
});

/* ---------- Render ---------- */
function renderAll() {
  ensureDay();
  const ch = myChar();
  $("#homeAvatar").src = ch.img; $("#quizAvatar").src = ch.img;
  $("#profileAvatar").src = ch.img; $("#tryChar").src = ch.img; $("#resultChar").src = ch.img;
  $("#homeName").textContent = S.name; $("#quizName").textContent = S.name; $("#profileName").textContent = S.name;
  $("#homeSub").textContent = "အဆင့် " + mm(level()) + " · " + tier();
  $("#profileSub").textContent = "ID " + S.roomCode.replace("QZ", "QZ") + " · အဆင့် " + mm(level()) + " · " + tier();
  const coins = "◉ " + mmNum(S.coins);
  $("#homeCoins").textContent = coins; $("#shopCoins").textContent = coins; $("#profileCoins").textContent = coins;
  const lh = $("#lhCoins"); if (lh) lh.textContent = coins;
  $("#roomCode").textContent = S.roomCode;
  $("#statGames").textContent = mmNum(S.games);
  $("#statAcc").textContent = mm(S.answeredTotal ? Math.round(S.correctTotal / S.answeredTotal * 100) : 0) + "%";
  $("#statBest").textContent = mmNum(S.bestScore);
  $("#soundState").textContent = S.sound ? "ဖွင့်ထား" : "ပိတ်ထား";
  $("#notifState").textContent = S.notif ? "ဖွင့်ထား" : "ပိတ်ထား";
  $("#soloBest").textContent = S.bestScore ? "အကောင်းဆုံး " + mmNum(S.bestScore) + " မှတ်" : "မကစားရသေးပါ";
  $("#soloLifelines").textContent = "၅၀:၅၀ ×" + mm(S.lifelines.fifty) + " · အချိန်တိုး ×" + mm(S.lifelines.time);
  $("#homeDailySub").textContent = S.daily.lastClaim === yangonToday()
    ? "ဒီနေ့ဆု ယူပြီးပါပြီ · ဆက်တိုက် " + mm(S.daily.streakDay) + " ရက်"
    : "ဒီနေ့ဆု မယူရသေးပါ · နှိပ်ပြီး ယူပါ";
  renderChars(); renderDaily(); renderMissions(); renderShop(); renderBoard();
  const muteBtn = $("#lvMuteBtn");
  if (muteBtn) muteBtn.textContent = S.sound ? "အသံ ဖွင့်" : "အသံ ပိတ်";
  if (window.SQ_LIVE && SQ_LIVE.onRender) SQ_LIVE.onRender();
  applyMotion();
  if (window.SQ_AVATAR) SQ_AVATAR.refresh();
}
/* Cinematic motion တပ်ဆင်မှု — screen အလိုက် လိုအပ်တာသာ mount လုပ်သည် */
function mountMotion(el, charId, seq, opts) {
  if (!el || !window.SQMotion || !SQMotion.available(charId)) return;
  const h = SQMotion.mount(el, charId, seq, opts);
  if (!h) { SQMotion.setChar(el, charId, seq); }
}
let introArtLoading = false;
function loadIntroArt() {
  const set = () => { ["#liveIntroImg", "#liveHomeIntroImg"].forEach(sel => {
    const i = $(sel); if (i && window.SQ_INTRO_IMG) i.src = window.SQ_INTRO_IMG; }); };
  if (window.SQ_INTRO_IMG) { set(); return; }
  if (introArtLoading) return; introArtLoading = true;
  const s = document.createElement("script"); s.src = "assets/js/intro.js?v=35";
  s.onload = set; document.head.appendChild(s);
}
function applyMotion() {
  if (!window.SQMotion) return;
  if (current === "login") mountMotion($("#loginHost"), "host", "wave");
  if (current === "home" || current === "livehome") loadIntroArt();
  const hasPhoto = window.SQ_AVATAR && SQ_AVATAR.hasPhoto();
  if (current === "home" && !hasPhoto) mountMotion($("#homeAvatar"), S.character, "idle");
  if (current === "profile") {
    if (!hasPhoto) mountMotion($("#profileAvatar"), S.character, "idle");
    SQMotion.syncContainer($("#charSelect"));
  }
  if (current === "shop") mountMotion($("#tryChar"), S.character, "idle");
  if (current === "result") {
    const good = quiz && quiz.correct / quiz.qs.length >= 0.4;
    mountMotion($("#resultChar"), S.character, good ? "celebrate" : "idle", { then: "idle" });
    if (good) SQMotion.setSeq($("#resultChar"), "celebrate", { then: "idle", restart: true });
  }
}
function renderChars() {
  $("#charSelect").innerHTML = CHARACTERS.map(c =>
    `<button class="charcard ${c.id === S.character ? "sel" : ""}" data-char="${c.id}">
       <img src="${c.img}" alt="" data-motion="${c.id}:idle"><b>${c.name}</b><span>${c.id === S.character ? "သုံးနေသည်" : "ရွေးမယ်"}</span></button>`).join("");
  $$("#charSelect [data-char]").forEach(b => b.onclick = () => {
    S.character = b.dataset.char; save(); renderAll(); toast(myChar().name + " ကို ရွေးထားပါပြီ");
  });
}
/* အမျိုးအစား chips */
let soloCat = "all", soloDiff = "medium", soloCount = 10;
function catButtons(el, withAll) {
  if (!el) return;
  el.innerHTML = window.SQ_CATEGORIES.filter(c => withAll || c.id !== "all")
    .map(c => `<button class="cat ${c.id === soloCat ? "sel" : ""}" data-cat="${c.id}">${c.label}</button>`).join("");
  $$("[data-cat]", el).forEach(b => b.onclick = () => { soloCat = b.dataset.cat; catButtons($("#soloCats"), true); if (el.id === "homeCats") go("solo"); });
}
catButtons($("#soloCats"), true);
$$("#soloDiff button").forEach(b => b.onclick = () => { soloDiff = b.dataset.diff; $$("#soloDiff button").forEach(x => x.classList.toggle("sel", x === b)); });
$$("#soloCount button").forEach(b => b.onclick = () => { soloCount = +b.dataset.count; $$("#soloCount button").forEach(x => x.classList.toggle("sel", x === b)); });

/* ---------- Solo ကစားပွဲ ---------- */
let quiz = null, timerId = null;
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pickQuestions() {
  const all = window.SQ_QUESTIONS;
  let pool = all.filter(q => (soloCat === "all" || q.category === soloCat) && (soloDiff === "all" || q.difficulty === soloDiff));
  let picked = shuffle(pool).slice(0, soloCount);
  if (picked.length < soloCount) {
    const rest = shuffle(all.filter(q => !picked.includes(q) && (soloCat === "all" || q.category === soloCat)));
    picked = picked.concat(rest.slice(0, soloCount - picked.length));
  }
  if (picked.length < soloCount) {
    const rest = shuffle(all.filter(q => !picked.includes(q)));
    picked = picked.concat(rest.slice(0, soloCount - picked.length));
  }
  return shuffle(picked).map(q => {
    const order = shuffle(q.choices.map((c, i) => ({ c, ok: i === q.answer })));
    return { ...q, shuffled: order, answerIdx: order.findIndex(o => o.ok) };
  });
}
function startSolo() {
  quiz = { qs: pickQuestions(), idx: 0, score: 0, correct: 0, locked: false, used5050: false, usedTime: false, timeLeft: 0, timeTotal: 0 };
  go("quiz"); showQuestion();
}
function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
function showQuestion() {
  const q = quiz.qs[quiz.idx];
  quiz.locked = false; quiz.used5050 = false; quiz.usedTime = false;
  quiz.timeTotal = quiz.timeLeft = q.difficulty === "easy" ? 20 : q.difficulty === "hard" ? 10 : 15;
  quiz.baseTotal = quiz.timeTotal;
  quiz.endsAt = Date.now() + quiz.timeTotal * 1000;
  const cat = window.SQ_CATEGORIES.find(c => c.id === q.category);
  $("#quizCat").textContent = cat.label + " · " + window.SQ_DIFFICULTY[q.difficulty];
  $("#quizQ").textContent = q.q;
  $("#quizMeta").textContent = "မေးခွန်း " + mm(quiz.idx + 1) + " / " + mm(quiz.qs.length) + " · မြန်မြန်ဖြေရင် အမှတ်ပိုရမယ်";
  $("#quizScore").textContent = mmNum(quiz.score) + " မှတ်";
  $("#fb").textContent = ""; $("#fb").className = "";
  $("#quizExplain").style.display = "none";
  $("#nextQBtn").style.display = "none";
  $("#reportBtn").textContent = S.reported.includes(q.id) ? "report ပို့ပြီးပါပြီ" : "မေးခွန်းမှား report";
  $("#quizAns").innerHTML = q.shuffled.map((o, i) =>
    `<button data-ans="${i}"><span class="k">${KEYS[i]}</span>${o.c}</button>`).join("");
  $$("#quizAns button").forEach(b => b.onclick = () => answer(+b.dataset.ans));
  updateLifelines(); drawTimer();
  stopTimer();
  timerId = setInterval(() => {
    /* timestamp အခြေခံ — tab နောက်ကွယ်ရောက်လည်း အချိန် မရပ်ပါ */
    quiz.timeLeft = Math.max(0, (quiz.endsAt - Date.now()) / 1000);
    if (quiz.timeLeft <= 0) { drawTimer(); answer(-1); return; }
    drawTimer();
  }, 100);
}
function drawTimer() {
  const pct = quiz.timeTotal ? quiz.timeLeft / quiz.timeTotal * 100 : 0;
  const t = $("#quizTimer");
  t.style.background = `conic-gradient(${quiz.timeLeft <= 5 ? "#f59e0b" : "#f6c453"} ${pct}%,rgba(255,255,255,.12) 0)`;
  $("#quizTimerNum").textContent = mm(Math.ceil(quiz.timeLeft));
}
function updateLifelines() {
  const f = $("#life5050"), t = $("#lifeTime");
  f.textContent = "၅၀ : ၅၀ (×" + mm(S.lifelines.fifty) + ")";
  t.textContent = "အချိန်တိုး +၅ စက္ကန့် (×" + mm(S.lifelines.time) + ")";
  const noLife = quiz.mode === "online-challenge"; /* တရားမျှတမှုအရ online စိန်ခေါ်မှုမှာ lifeline မသုံး */
  f.disabled = noLife || quiz.locked || quiz.used5050 || S.lifelines.fifty <= 0;
  t.disabled = noLife || quiz.locked || quiz.usedTime || S.lifelines.time <= 0;
}
function answer(i) {
  if (!quiz || quiz.locked) return;
  quiz.locked = true; stopTimer();
  const q = quiz.qs[quiz.idx];
  const btns = $$("#quizAns button");
  btns.forEach((b, bi) => {
    b.disabled = true;
    if (bi === q.answerIdx) { b.classList.add("right"); b.insertAdjacentHTML("beforeend", '<span class="ans-mark" aria-label="အဖြေမှန်">✓</span>'); }
    else if (bi === i) { b.classList.add("wrong"); b.insertAdjacentHTML("beforeend", '<span class="ans-mark" aria-label="အဖြေမှား">✗</span>'); }
  });
  /* Step 2: online challenge အဖြေများကို server အမှတ်တွက်ရန် မှတ်သည် */
  quiz.answers = quiz.answers || [];
  quiz.answers[quiz.idx] = { id: q.id, choice: i >= 0 ? q.shuffled[i].c : null,
                             timeLeft: Math.round(quiz.timeLeft * 10) / 10 };
  const fb = $("#fb");
  if (i === q.answerIdx) {
    const gained = 100 + Math.round(Math.min(quiz.timeLeft, quiz.baseTotal || quiz.timeTotal)) * 10;
    quiz.score += gained; quiz.correct++;
    fb.textContent = "✓ မှန်ပါတယ်။ +" + mmNum(gained) + " မှတ်"; fb.className = "";
    beep(880, 0.18); haptic(35);
  } else {
    fb.textContent = i < 0 ? "✗ အချိန်ကုန်သွားပါပြီ။ အဖြေမှန်မှာ ✓ ပြထားပါတယ်။" : "✗ မှားပါတယ်။ အဖြေမှန်မှာ ✓ ပြထားပါတယ်။";
    fb.className = "bad"; beep(220, 0.25); haptic([70, 40, 70]);
  }
  $("#quizScore").textContent = mmNum(quiz.score) + " မှတ်";
  $("#quizExplainText").textContent = q.explanation;
  $("#quizExplain").style.display = "block";
  $("#nextQBtn").textContent = quiz.idx + 1 >= quiz.qs.length ? "ရလဒ် ကြည့်မယ် ›" : "နောက်မေးခွန်း ›";
  $("#nextQBtn").style.display = "block";
  updateLifelines();
}
$("#nextQBtn").onclick = () => {
  if (!quiz || quiz.finished) return;
  if (quiz.idx + 1 >= quiz.qs.length) finishSolo();
  else { quiz.idx++; showQuestion(); }
};
$("#life5050").onclick = () => {
  if (!quiz || quiz.locked || quiz.used5050 || S.lifelines.fifty <= 0) return;
  quiz.used5050 = true; S.lifelines.fifty--; save();
  const q = quiz.qs[quiz.idx];
  const wrong = shuffle([0, 1, 2, 3].filter(i => i !== q.answerIdx)).slice(0, 2);
  $$("#quizAns button").forEach((b, bi) => { if (wrong.includes(bi)) { b.classList.add("dim"); b.disabled = true; } });
  updateLifelines(); toast("အဖြေမှား ၂ ခု ဖယ်ပေးလိုက်ပါပြီ");
};
$("#lifeTime").onclick = () => {
  if (!quiz || quiz.locked || quiz.usedTime || S.lifelines.time <= 0) return;
  quiz.usedTime = true; S.lifelines.time--; save();
  quiz.timeLeft += 5; quiz.timeTotal += 5; quiz.endsAt += 5000; drawTimer(); updateLifelines();
  toast("အချိန် ၅ စက္ကန့် တိုးပေးလိုက်ပါပြီ");
};
$("#reportBtn").onclick = () => {
  if (!quiz) return;
  const q = quiz.qs[quiz.idx];
  if (!S.reported.includes(q.id)) { S.reported.push(q.id); save(); }
  $("#reportBtn").textContent = "report ပို့ပြီးပါပြီ";
  toast("မေးခွန်းကို စစ်ဆေးရန် မှတ်သားထားပါပြီ");
};
$("#quitQuizBtn").onclick = () => { stopTimer(); quiz = null; go("solo"); };
$("#startSoloBtn").onclick = startSolo;
$("#playAgainBtn").onclick = startSolo;
function finishSolo() {
  if (!quiz || quiz.finished) return; /* နှစ်ခါနှိပ်မိရင် ဆု နှစ်ခါ မရစေရန် */
  quiz.finished = true;
  ensureDay();
  const coins = quiz.correct * 10 + (quiz.correct === quiz.qs.length ? 50 : 0);
  const xp = quiz.correct * 10 + 20;
  S.coins += coins; S.xp += xp; S.games++;
  S.correctTotal += quiz.correct; S.answeredTotal += quiz.qs.length;
  if (quiz.score > S.bestScore) S.bestScore = quiz.score;
  S.missions.games++; S.missions.correct += quiz.correct;
  save();
  const ratio = quiz.correct / quiz.qs.length;
  $("#resultTitle").textContent = ratio === 1 ? "အကုန်မှန် ချန်ပီယံ" : ratio >= 0.7 ? "အရမ်းကောင်းပါတယ်" : ratio >= 0.4 ? "ကောင်းပါတယ်" : "ကြိုးစားထားပါတယ်";
  $("#resultSub").textContent = "တစ်ယောက်တည်း ကစားပွဲ · " + mmNum(quiz.score) + " မှတ်";
  $("#resultCorrect").textContent = mm(quiz.correct) + "/" + mm(quiz.qs.length);
  $("#resultCoins").textContent = "+" + mmNum(coins);
  $("#resultXp").textContent = "+" + mmNum(xp);
  $("#resultSpeech").textContent = ratio >= 0.7 ? "ဂုဏ်ယူပါတယ်၊ ဒီလိုပဲ ဆက်ကြိုးစားပါ။" : "နောက်တစ်ပွဲ ထပ်ကြိုးစားကြည့်ပါ၊ ရှင်းပြချက်တွေ ပြန်ဖတ်ရင် ပိုမှန်လာပါမယ်။";
  go("result");
}
$("#shareBtn").onclick = async () => {
  const text = "ရွှေဉာဏ်စမ်း မှာ " + $("#resultCorrect").textContent + " မှန်ပြီး " + $("#resultSub").textContent + " ရခဲ့ပါတယ်။";
  try {
    if (navigator.share) { await navigator.share({ title: "ရွှေဉာဏ်စမ်း", text }); return; }
    await navigator.clipboard.writeText(text); toast("ရလဒ်စာသား ကူးယူပြီးပါပြီ");
  } catch (e) { toast("မျှဝေလို့ မရသေးပါ"); }
};

/* ---------- နေ့စဉ်ဆု / တာဝန် ---------- */
function renderDaily() {
  const claimedToday = S.daily.lastClaim === yangonToday();
  const todayIdx = claimedToday ? S.daily.streakDay - 1 : S.daily.streakDay % 7;
  $("#dailySub").textContent = "နေ့တိုင်း ဝင်ပြီး ဆုယူပါ · ဆက်တိုက် " + mm(S.daily.streakDay) + " ရက်";
  $("#dailyRewards").innerHTML = DAILY_REWARDS.map((r, i) => {
    const cls = i < todayIdx || (claimedToday && i <= todayIdx) ? "done" : i === todayIdx ? "today" : "";
    const mark = cls === "done" ? "✓ " : "";
    return `<div class="rday ${cls}">${mm(i + 1)} ရက်<b>${mark}${mmNum(r)}</b></div>`;
  }).join("");
  const btn = $("#claimDailyBtn");
  btn.disabled = claimedToday;
  btn.textContent = claimedToday ? "ဒီနေ့ဆု ယူပြီးပါပြီ" : "ဒီနေ့ဆု ◉ " + mmNum(DAILY_REWARDS[todayIdx]) + " ယူမယ်";
}
$("#claimDailyBtn").onclick = () => {
  if (S.daily.lastClaim === yangonToday()) { toast("ဒီနေ့ဆု ယူပြီးပါပြီ"); return; }
  const idx = S.daily.streakDay % 7;
  S.coins += DAILY_REWARDS[idx];
  S.daily.streakDay++; S.daily.lastClaim = yangonToday();
  save(); renderAll(); beep(1046, 0.2);
  toast("နေ့စဉ်ဆု ◉ " + mmNum(DAILY_REWARDS[idx]) + " ရပါပြီ");
};
const MISSIONS = [
  { id: "games3", name: "Solo ၃ ပွဲ ကစားပါ", target: 3, get: () => S.missions.games, reward: 100, unit: "ပွဲ" },
  { id: "correct10", name: "အဖြေမှန် ၁၀ ခု ရပါ", target: 10, get: () => S.missions.correct, reward: 150, unit: "ခု" },
  { id: "games1", name: "Solo ၁ ပွဲ ပြီးအောင် ကစားပါ", target: 1, get: () => S.missions.games, reward: 50, unit: "ပွဲ" }
];
function renderMissions() {
  $("#missions").innerHTML = MISSIONS.map(m => {
    const cur = Math.min(m.get(), m.target), done = cur >= m.target, claimed = S.missions.claimed.includes(m.id);
    const pct = Math.round(cur / m.target * 100);
    const act = claimed ? `<span class="sc">ယူပြီးပြီ</span>`
      : done ? `<button class="buybtn" data-mission="${m.id}">◉ ${mmNum(m.reward)} ယူမယ်</button>`
      : `<span class="sc">◉ ${mmNum(m.reward)}</span>`;
    return `<div class="row mission"><span style="flex:1"><b>${m.name}</b><span>${mm(cur)} / ${mm(m.target)} ${m.unit} ပြီးပြီ</span><div class="bar"><i style="width:${pct}%"></i></div></span>${act}</div>`;
  }).join("");
  $$("#missions [data-mission]").forEach(b => b.onclick = () => {
    const m = MISSIONS.find(x => x.id === b.dataset.mission);
    if (!m || S.missions.claimed.includes(m.id) || m.get() < m.target) return;
    S.missions.claimed.push(m.id); S.coins += m.reward; save(); renderAll();
    toast("တာဝန်ဆု ◉ " + mmNum(m.reward) + " ရပါပြီ");
  });
}

/* ---------- ဆိုင် ---------- */
let tryCosmetic = null;
function renderShop() {
  const payEnabled = !!(window.SQ_PAY && SQ_PAY.enabled);
  const payNote = $("#payNote");
  if (!payEnabled) {
    /* Yan: payment ခဏပိတ်ထား — coin ထုပ် ဝယ်ခလုတ် မပြဘဲ မကြာမီ note သာ */
    $("#coinPacks").innerHTML =
      `<div class="fair" style="grid-column:1/-1;text-align:center"><b>ငွေပေးချေမှု မကြာမီ</b><br>Coin ထုပ်များ ဝယ်ယူမှုကို ခဏ ပိတ်ထားပါတယ် — ကစားပြီး coin စုနိုင်ပါတယ်။</div>`;
    if (payNote) payNote.style.display = "none";
  } else {
    if (payNote) payNote.style.display = "";
    $("#coinPacks").innerHTML = COIN_PACKS.map((p, i) =>
      `<div class="shopitem ${p.hot ? "hot" : ""}"><div class="amt">◉ ${mmNum(p.amt)}</div><div class="lbl">${p.label}</div><button data-pack="${i}">${p.price}</button></div>`).join("");
    $$("#coinPacks [data-pack]").forEach(b => b.onclick = () => {
      if (window.SQ_PAY_UI) SQ_PAY_UI.openPack(+b.dataset.pack);
      else toast("ငွေပေးချေမှုစနစ် မကြာမီ လာပါမယ်");
    });
  }
  const life = [
    { id: "fifty", name: "၅၀ : ၅၀ ကတ် ×၃", desc: "Solo သာ · အဖြေမှား ၂ ခု ဖယ်ပေးသည်", price: 150, count: S.lifelines.fifty },
    { id: "time", name: "အချိန်တိုးကတ် ×၃", desc: "Solo သာ · အချိန် ၅ စက္ကန့် တိုးပေးသည်", price: 120, count: S.lifelines.time }
  ];
  $("#lifelineShop").innerHTML = life.map(l =>
    `<div class="row"><span><b>${l.name}</b><span>${l.desc} · လက်ရှိ ×${mm(l.count)}</span></span>
     <button class="buybtn" data-life="${l.id}" data-price="${l.price}">◉ ${mmNum(l.price)}</button></div>`).join("");
  $$("#lifelineShop [data-life]").forEach(b => b.onclick = () => {
    const price = +b.dataset.price;
    if (S.coins < price) { toast("coin မလုံလောက်ပါ — ကစားပြီး coin စုပါ"); return; }
    S.coins -= price; S.lifelines[b.dataset.life] += 3; save(); renderAll();
    toast("အကူအညီကတ် ၃ ကတ် ရပါပြီ");
  });
  $("#cosmeticShop").innerHTML = COSMETICS.map(c => {
    const owned = S.ownedCosmetics.includes(c.id), equipped = S.equippedCosmetic === c.id;
    const btn = equipped ? `<button class="buybtn owned" data-cos="${c.id}">ဝတ်ထားသည်</button>`
      : owned ? `<button class="buybtn" data-cos="${c.id}">လဲဝတ်မယ်</button>`
      : c.soon ? `<button class="buybtn" data-cos="${c.id}">မကြာမီ</button>`
      : `<button class="buybtn" data-cos="${c.id}">◉ ${mmNum(c.price)}</button>`;
    return `<div class="row"><span><b>${c.name}</b><span>${c.desc}</span></span>${btn}</div>`;
  }).join("");
  $$("#cosmeticShop [data-cos]").forEach(b => b.onclick = () => {
    const c = COSMETICS.find(x => x.id === b.dataset.cos);
    tryCosmetic = c; drawTry();
    if (c.soon && !S.ownedCosmetics.includes(c.id)) {
      toast(c.name + " မကြာမီ လာပါမယ် — အစမ်းဝတ်ပြထားပါတယ်"); return;
    }
    if (!S.ownedCosmetics.includes(c.id)) {
      if (S.coins < c.price) { toast("coin မလုံလောက်ပါ — အစမ်းဝတ်ပြထားပါတယ်"); return; }
      S.coins -= c.price; S.ownedCosmetics.push(c.id); S.equippedCosmetic = c.id;
      save(); renderAll(); drawTry(); toast(c.name + " ဝယ်ပြီး ဝတ်ထားပါပြီ"); return;
    }
    S.equippedCosmetic = S.equippedCosmetic === c.id ? null : c.id;
    save(); renderAll(); drawTry();
    toast(S.equippedCosmetic ? c.name + " လဲဝတ်ထားပါပြီ" : c.name + " ချွတ်ထားပါပြီ");
  });
  drawTry();
  renderPoseShop();
}
let poseTab = "pose", tryPose = null, tryFrame = null, tryBg = null;
function renderPoseShop() {
  const grid = $("#poseGrid"); if (!grid) return;
  $$("#poseTabs button").forEach(b => {
    b.classList.toggle("sel", b.dataset.ptab === poseTab);
    b.onclick = () => { poseTab = b.dataset.ptab; renderPoseShop(); };
  });
  const ch = myChar();
  const selPose = tryPose || POSES.find(x => x.id === S.equippedPose) || POSES[0];
  const selFrame = tryFrame || POSE_FRAMES.find(x => x.id === S.equippedFrame) || POSE_FRAMES[0];
  const selBg = tryBg || POSE_BGS.find(x => x.id === S.equippedBg) || POSE_BGS[0];
  const prev = $("#posePreview");
  prev.className = "pose-preview bg-" + selBg.id + " f-" + selFrame.id;
  const pimg = $("#posePreviewImg");
  pimg.src = ch.img;
  pimg.dataset.motion = S.character + ":" + selPose.seq;
  pimg.dataset.motionH = "190";
  if (window.SQMotion) SQMotion.syncContainer(prev);
  $("#posePreviewName").textContent = S.name;
  $("#posePreviewTag").textContent =
    (S.equippedPose === selPose.id && S.equippedFrame === selFrame.id && S.equippedBg === selBg.id)
      ? "တပ်ထားသည်" : "စမ်းကြည့်နေသည်";
  const sets = {
    pose: { items: POSES, owned: S.ownedPoses, equipped: S.equippedPose,
      thumb: it => `<img src="${ch.img}" alt="" data-motion="${S.character}:${it.seq}" data-motion-h="120">` },
    frame: { items: POSE_FRAMES, owned: S.ownedFrames, equipped: S.equippedFrame,
      thumb: it => `<span class="pose-thumb-frame f-${it.id}"><img src="${ch.img}" alt=""></span>` },
    bg: { items: POSE_BGS, owned: S.ownedBgs, equipped: S.equippedBg,
      thumb: it => `<span class="pose-thumb-bg bg-${it.id}"><img src="${ch.img}" alt=""></span>` }
  };
  const set = sets[poseTab];
  grid.innerHTML = set.items.map(it => {
    const owned = set.owned.includes(it.id), equipped = set.equipped === it.id;
    const btn = equipped ? "တပ်ထားသည်" : owned ? "တပ်မယ်" : "◉ " + mmNum(it.price);
    return `<div class="pose-item ${equipped ? "sel" : ""}" data-pose-item="${it.id}">
      <div class="pose-ph">${set.thumb(it)}</div>
      <div class="pose-pn">${it.name}</div>
      <button class="pose-buy ${equipped ? "own" : ""}" data-pose-buy="${it.id}">${btn}</button></div>`;
  }).join("");
  if (window.SQMotion) SQMotion.syncContainer(grid);
  const applyTry = id => {
    if (poseTab === "pose") tryPose = POSES.find(x => x.id === id);
    else if (poseTab === "frame") tryFrame = POSE_FRAMES.find(x => x.id === id);
    else tryBg = POSE_BGS.find(x => x.id === id);
  };
  $$("#poseGrid [data-pose-item]").forEach(el => el.onclick = () => { applyTry(el.dataset.poseItem); renderPoseShop(); });
  $$("#poseGrid [data-pose-buy]").forEach(b => b.onclick = ev => {
    ev.stopPropagation();
    const id = b.dataset.poseBuy;
    applyTry(id);
    const ownedKey = poseTab === "pose" ? "ownedPoses" : poseTab === "frame" ? "ownedFrames" : "ownedBgs";
    const equipKey = poseTab === "pose" ? "equippedPose" : poseTab === "frame" ? "equippedFrame" : "equippedBg";
    const item = set.items.find(x => x.id === id);
    if (!S[ownedKey].includes(id)) {
      if (S.coins < item.price) { toast("coin မလုံလောက်ပါ — စမ်းပြထားပါတယ်"); renderPoseShop(); return; }
      S.coins -= item.price; S[ownedKey].push(id);
      toast(item.name + " ဝယ်ပြီးပါပြီ");
    }
    S[equipKey] = id; save(); renderAll();
    toast(item.name + " တပ်ထားပါပြီ — Live lobby မှာ ပေါ်ပါမယ်");
  });
}
function drawTry() {
  const c = tryCosmetic || COSMETICS.find(x => x.id === S.equippedCosmetic);
  const frame = $("#tryFrame");
  frame.className = "tryframe" + (c && c.kind.startsWith("frame") ? " " + c.kind : "");
  $("#trySpark").style.display = c && c.kind === "sparkle" ? "block" : "none";
  if (c) { $("#tryName").textContent = c.name; $("#tryDesc").textContent = c.desc + (S.ownedCosmetics.includes(c.id) ? " · ပိုင်ဆိုင်ထားသည်" : " · ◉ " + mmNum(c.price)); }
}

/* ---------- အဆင့်ဇယား (v32: server အစစ်၊ နမူနာ မပါ) ----------
   week = weekly tournament board, month = season board (same
   tournament-board payload as the tournament screen, window.__sqTour),
   friends = honest empty state pointing at the friends screen. */
let boardTab = "week";
const escHtml = s => String(s == null ? "" : s).replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
$$("#boardTabs button").forEach(b => b.onclick = () => {
  boardTab = b.dataset.board;
  $$("#boardTabs button").forEach(x => x.classList.toggle("sel", x === b));
  renderBoard();
});
function renderBoard() {
  const host = $("#boardList"); if (!host) return;
  const thumb = (opts) => window.SQ_AVATAR
    ? SQ_AVATAR.thumbHtml(Object.assign({ cls: "sq-photo-md" }, opts)) : "";
  const meRow = `<div class="row me lb-row"><b class="lb-rank first">—</b>${thumb({ me: true, char: S.character })}<span class="lb-name"><b>${escHtml(S.name)} (ကျွန်တော်)</b><span>အကောင်းဆုံး မှတ် · အဆင့် ${mm(level())}</span></span><span class="sc">${mmNum(S.bestScore)}</span></div>`;
  if (boardTab === "friends") {
    host.innerHTML = `<div class="count tour-empty">သူငယ်ချင်းအဆင့်ဇယား သီးသန့် မရှိသေးပါ။<br>သူငယ်ချင်းများနှင့် စိန်ခေါ်ပွဲ ကစားရန် «သူငယ်ချင်း» စာမျက်နှာသို့ သွားပါ။</div>` + meRow;
    return;
  }
  const tour = window.__sqTour || {};
  const data = tour.data;
  /* v34: only fetch when idle/stale — fetching unconditionally here
     re-triggered itself on every render, latching the board on
     "loading" and hammering the server while it was unreachable. */
  if (!data && window.__sqFetchTour && !tour.fetching &&
      (tour.status === "idle" || Date.now() - (tour.fetchedAt || 0) > 30000))
    window.__sqFetchTour(false);
  const board = data && (boardTab === "week" ? data.weekly : data.season);
  if (!board) {
    host.innerHTML = `<div class="count">${tour.status === "error"
      ? "အဆင့်ဇယား ဖွင့်မရသေးပါ — internet စစ်ပါ။<br><button class=\"retrybtn\" data-sq-retry-tour type=\"button\">ထပ်ကြိုးစားမယ်</button>"
      : "အဆင့်ဇယား ဖွင့်နေပါတယ်… (ပြိုင်ပွဲ စာမျက်နှာမှ အချက်အလက် ယူသည်)"}</div>` + meRow;
    return;
  }
  const rows = (board.rows || []).map(r =>
    `<div class="row lb-row${r.me ? " me" : ""}"><b class="lb-rank${r.rank === 1 ? " first" : ""}">${mm(r.rank)}</b>${thumb(r.me
      ? { me: true, name: r.name, version: r.avatarVersion, char: r.character || S.character }
      : { name: r.name, version: r.avatarVersion, char: r.character })}<span class="lb-name"><b>${escHtml(r.name)}${r.me ? " (ကျွန်တော်)" : ""}</b><span>အဖြေမှန် ${mm(r.correct || 0)} · ကစားပြီး ${mm(r.days || 0)} ရက်</span></span><span class="sc">${mmNum(r.score)}</span></div>`);
  if (!rows.length)
    rows.push(`<div class="count tour-empty">${boardTab === "week" ? "ဒီအပတ်" : "ဒီလ"} ဘယ်သူမှ နေ့စဉ် ပြိုင်ပွဲ မကစားရသေးပါ။<br>ပြိုင်ပွဲ ကစားရင် အမှတ် ဒီမှာ ပေါ်လာပါမယ်။</div>`);
  if (board.me && board.me.rank > (board.rows || []).length)
    rows.push(`<div class="row me lb-row"><b class="lb-rank">${mm(board.me.rank)}</b>${thumb({ me: true, name: board.me.name, version: board.me.avatarVersion, char: board.me.character || S.character })}<span class="lb-name"><b>${escHtml(board.me.name)} (ကျွန်တော်)</b><span>အဖြေမှန် ${mm(board.me.correct || 0)} · ကစားပြီး ${mm(board.me.days || 0)} ရက်</span></span><span class="sc">${mmNum(board.me.score)}</span></div>`);
  host.innerHTML = rows.join("");
}

/* ---------- ဝင်/ထွက် / profile ---------- */
$("#guestBtn").onclick = () => { save(); go("home"); toast("ဧည့်သည်အဖြစ် ဝင်လာပါပြီ"); };
/* login/register ကို assets/js/account.js က ကိုင်တွယ်သည် (Step 1) */
$("#logoutBtn").onclick = () => { save(); go("login"); };
$("#saveNameBtn").onclick = () => {
  const name = $("#nameInput").value.trim().slice(0, 24);
  if (!name) { toast("အမည်အသစ် ရိုက်ထည့်ပါ"); return; }
  S.name = name; save(); renderAll(); toast("အမည် ပြောင်းပြီးပါပြီ");
};
$("#soundRow").onclick = () => {
  S.sound = !S.sound;
  if (S.feat && S.feat.settings) { S.feat.settings.music = S.sound; S.feat.settings.sfx = S.sound; }
  save(); renderAll();
  if (window.SQBgm) {
    if (SQBgm.setMusicMuted) SQBgm.setMusicMuted(!S.sound);
    if (SQBgm.setSfxMuted) SQBgm.setSfxMuted(!S.sound);
    SQBgm.setMuted(!S.sound);
  }
  if (S.sound) beep(880, 0.15);
};
/* v30 real Web Push opt-in (friend request / challenge alerts).
   Needs account + browser/PWA push support; the Android WebView APK
   cannot receive Web Push — say so honestly instead of faking a toggle. */
function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window &&
    "Notification" in window;
}
function b64urlToBytes(str) {
  const pad = "=".repeat((4 - str.length % 4) % 4);
  const raw = atob((str + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
$("#notifRow").onclick = async () => {
  const row = $("#notifRow");
  if (!pushSupported()) {
    S.notif = false; save(); renderAll();
    toast("ဒီ browser/app မှာ push အကြောင်းကြားစာ မရပါ — browser မှာ ဖွင့်ပြီး ဖွင့်ကြည့်ပါ");
    return;
  }
  const sess = window.SQ_ACCOUNT && SQ_ACCOUNT.session;
  if (!sess) { toast("အကြောင်းကြားစာ ရဖို့ အကောင့် ဝင်ပါ"); go("login"); return; }
  row.disabled = true;
  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (existing && S.notif) {
      await SQ_ACCOUNT.api("push-unsubscribe", { endpoint: existing.endpoint });
      await existing.unsubscribe();
      S.notif = false; save(); renderAll();
      toast("အကြောင်းကြားစာ ပိတ်ထားပါပြီ");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      S.notif = false; save(); renderAll();
      toast("အကြောင်းကြားစာ ခွင့်ပြုချက် မရပါ — browser settings မှာ ဖွင့်ပါ");
      return;
    }
    const cfg = await SQ_ACCOUNT.api("push-config", {});
    if (!cfg.publicKey) throw new Error("no_key");
    const sub = existing || await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64urlToBytes(cfg.publicKey) });
    await SQ_ACCOUNT.api("push-subscribe", { subscription: sub.toJSON() });
    S.notif = true; save(); renderAll();
    toast("အကြောင်းကြားစာ ဖွင့်ထားပါပြီ — သူငယ်ချင်း တောင်းဆိုမှုနဲ့ စိန်ခေါ်မှုတွေ သိရပါမယ်");
  } catch (e) {
    toast("အကြောင်းကြားစာ ဖွင့်လို့ မရပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ");
  } finally { row.disabled = false; }
};
$("#friendSearchBtn").onclick = () => toast("သူငယ်ချင်း ရှာဖွေမှုအတွက် အကောင့် ဝင်ပါ");

/* ---------- စတင် ---------- */
save(); renderAll();
const startScreen = (location.hash || "").replace("#", "");
window.SQ_START_SCREEN = startScreen;
if (window.__sqLoadDone) requestAnimationFrame(() => window.__sqLoadDone());
/* v34: #lobby/#live deep links used to land on an inactive stage with
   no nav and no exit — route them to the live home instead. */
go(["home", "solo", "livehome", "friends", "tour", "shop", "daily", "board", "profile", "login"].includes(startScreen)
  ? startScreen
  : (startScreen === "lobby" || startScreen === "live" ? "livehome" : "login"));
/* v12 update flow: GitHub Pages caches index.html/sw.js for 600s, so bypass
   the HTTP cache for the worker script, check for a new worker on load and
   whenever the tab is shown again, and reload once when a new worker takes
   control (only if this page was already controlled — never on first install). */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    try {
      if (sessionStorage.getItem("sq-sw-reloaded")) return;
      sessionStorage.setItem("sq-sw-reloaded", "1");
    } catch (e) {}
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
    const check = () => { try { reg.update(); } catch (e) {} };
    check();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
  }).catch(() => {});
}
window.SQ = { get state() { return S; }, go, startSolo, answer, save, toast, beep, mm, mmNum, myChar, CHARACTERS, renderAll, shuffle, POSES, POSE_FRAMES, POSE_BGS, poseCode, parsePoseCode };

/* ============================================================
   v14 features — Friends (code/async) · Daily Tournament ·
   Settings · Profile stats · Share
   Honest scope: local friends are code-based async; the daily
   tournament (v30) is a REAL server tournament — no sample rows.
   Additive section: wraps existing result
   paths, replaces only the old friends/tour placeholder screens.
   ============================================================ */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const genCode = (prefix, n) => prefix + Array.from({ length: n },
    () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");

  /* ---------- feature state (inside S, persisted by save()) ---------- */
  S.feat = Object.assign({
    friendCode: genCode("SQ-", 6),
    friends: [],            /* {code,name,w,l,d} local list only */
    challenges: [],         /* {code,friendCode,friendName,myScore,myCorrect,oppScore,result,winCounted,date} */
    tournament: {},         /* { "YYYY-MM-DD": {score,correct,prize,rank} } one attempt/day */
    settings: { music: true, sfx: true, vibrate: true },
    matches: S.games || 0,  /* seeded from existing solo count */
    wins: 0,
    liveCounted: []         /* match keys already counted in stats */
  }, S.feat || {});
  S.feat.settings = Object.assign({ music: true, sfx: true, vibrate: true }, S.feat.settings);
  if (!Array.isArray(S.feat.friends)) S.feat.friends = [];
  if (!Array.isArray(S.feat.challenges)) S.feat.challenges = [];
  if (!Array.isArray(S.feat.liveCounted)) S.feat.liveCounted = [];
  const F = S.feat;
  save();

  /* ---------- seeded question set (same set+order for same code) ---------- */
  function seedRng(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h |= 0; h = h + 0x6D2B79F5 | 0;
      let t = Math.imul(h ^ h >>> 15, 1 | h);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function seededShuffle(a, rnd) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function seededQuestions(seed, n) {
    const rnd = seedRng(seed);
    return seededShuffle(window.SQ_QUESTIONS, rnd).slice(0, n).map(q => {
      const order = seededShuffle(q.choices.map((c, i) => ({ c, ok: i === q.answer })), rnd);
      return { ...q, shuffled: order, answerIdx: order.findIndex(o => o.ok) };
    });
  }
  function startSeeded(mode, seed, meta) {
    quiz = { qs: seededQuestions(seed, 10), idx: 0, score: 0, correct: 0, locked: false,
             used5050: false, usedTime: false, timeLeft: 0, timeTotal: 0, mode, seed, meta: meta || {} };
    go("quiz"); showQuestion();
    toast("စိန်ခေါ်မှု စတင်ပါပြီ — မေးခွန်း ၁၀ ခု");
  }

  /* ---------- share (Web Share API + clipboard + textarea fallback) ---------- */
  let lastShareText = "";
  async function shareText(text) {
    lastShareText = text;
    try {
      if (navigator.share) { await navigator.share({ title: "ရွှေဉာဏ်စမ်း · ShweQuiz", text }); return true; }
    } catch (e) { if (e && e.name === "AbortError") return false; }
    try {
      await navigator.clipboard.writeText(text);
      toast("မျှဝေစာသား ကူးယူပြီးပါပြီ — သူငယ်ချင်းကို ပို့ပေးပါ"); return true;
    } catch (e) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove();
      toast(ok ? "မျှဝေစာသား ကူးယူပြီးပါပြီ — သူငယ်ချင်းကို ပို့ပေးပါ" : "ကူးယူလို့ မရပါ — စာသားကို ကိုယ်တိုင် ကူးပါ");
      return ok;
    } catch (e) { toast("မျှဝေလို့ မရသေးပါ"); return false; }
  }
  const copyText = async text => {
    try { await navigator.clipboard.writeText(text); toast("ကူးယူပြီးပါပြီ"); }
    catch (e) { shareText(text); }
  };

  /* ---------- audio settings wiring (bgm.js music/sfx separate) ---------- */
  function applyAudio() {
    S.sound = !!(F.settings.music || F.settings.sfx);
    if (window.SQBgm) {
      if (SQBgm.setMusicMuted) SQBgm.setMusicMuted(!F.settings.music);
      if (SQBgm.setSfxMuted) SQBgm.setSfxMuted(!F.settings.sfx);
      SQBgm.setMuted(!S.sound);
    }
  }
  const _beep = beep;
  beep = function (freq, dur) { if (F.settings.sfx) _beep(freq, dur); };
  if (window.SQ) SQ.beep = beep;

  /* ---------- vibration on answer ---------- */
  const buzz = (pattern, fromTap) => {
    if (!F.settings.vibrate || !navigator.vibrate) return;
    const ua = navigator.userActivation;
    if (ua && !(fromTap ? ua.isActive : ua.hasBeenActive)) return;
    try { navigator.vibrate(pattern); } catch (e) {}
  };
  const _answer = answer;
  answer = function (i) {
    const wasLocked = !quiz || quiz.locked;
    _answer(i);
    if (!wasLocked && quiz) buzz(i === quiz.qs[quiz.idx].answerIdx ? 35 : [70, 40, 70], true);
  };
  if (window.SQ) SQ.answer = answer;

  /* ---------- result hooks: stats + challenge/tournament recording ---------- */
  const _finishSolo = finishSolo;
  finishSolo = function () {
    if (!quiz || quiz.finished) return;
    const mode = (quiz && quiz.mode) || "solo";
    const meta = (quiz && quiz.meta) || {};
    const score = quiz.score, correct = quiz.correct, total = quiz.qs.length;
    _finishSolo();                       /* coins/xp/games/totals/best + result screen */
    F.matches++;
    const extra = $("#fxResultExtra");
    const again = $("#playAgainBtn");
    if (mode === "challenge") {
      let rec = F.challenges.find(c => c.code === meta.code);
      if (!rec) {
        rec = { code: meta.code, friendCode: meta.friendCode || "", friendName: meta.friendName || "",
                myScore: score, myCorrect: correct, oppScore: null, result: null,
                winCounted: false, date: yangonToday() };
        F.challenges.unshift(rec);
      } else { rec.myScore = score; rec.myCorrect = correct; }
      if (meta.oppScore != null && meta.oppScore !== "") rec.oppScore = +meta.oppScore;
      let verdict = "";
      if (rec.oppScore != null) verdict = settleChallenge(rec);
      $("#resultTitle").textContent = "စိန်ခေါ်မှု ရလဒ်";
      $("#resultSub").textContent = (rec.friendName ? rec.friendName + " နှင့် စိန်ခေါ်မှု · " : "စိန်ခေါ်မှု · ") + mmNum(score) + " မှတ်";
      extra.innerHTML = `<div class="fx-codebox"><b>${esc(rec.code)}</b>
        <span>စိန်ခေါ်မှုကုဒ် — ဒီကုဒ်နဲ့ ကိုယ့်အမှတ်ကို သူငယ်ချင်းကို ပို့ပါ။ သူက ဒီကုဒ်ရိုက်ပြီး မေးခွန်း ၁၀ ခုအတူတူ ဖြေရပါမယ်။</span></div>
        ${verdict ? `<div class="fx-verdict">${esc(verdict)}</div>` : ""}`;
      extra.style.display = "block";
      lastShareText = "ရွှေဉာဏ်စမ်း စိန်ခေါ်မှု\nကုဒ်: " + rec.code + "\n" + S.name +
        " ရမှတ်: " + score + " မှတ် (" + correct + "/" + total + " မှန်)\n" +
        "ဒီကုဒ်ကို သူငယ်ချင်းများ စာမျက်နှာမှာ ရိုက်ထည့်ပြီး မေးခွန်းအတူတူ ဖြေကာ အမှတ် နှိုင်းယှဉ်ပါ။";
      again.textContent = "သူငယ်ချင်းများ စာမျက်နှာသို့";
      again.onclick = () => go("friends");
    } else if (mode === "online-challenge") {
      $("#resultTitle").textContent = "Online စိန်ခေါ်မှု ရလဒ်";
      $("#resultSub").textContent = (meta.opponentName ? meta.opponentName + " နှင့် စိန်ခေါ်မှု · " : "စိန်ခေါ်မှု · ") + mmNum(score) + " မှတ်";
      extra.innerHTML = `<div class="fx-verdict" id="fxOnlineVerdict">အမှတ်ကို server သို့ ပို့နေပါတယ်…</div>`;
      extra.style.display = "block";
      lastShareText = "ရွှေဉာဏ်စမ်း Online စိန်ခေါ်မှု\n" + S.name + " ရမှတ်: " + score +
        " မှတ် (" + correct + "/" + total + " မှန်)";
      again.textContent = "သူငယ်ချင်းများ စာမျက်နှာသို့";
      again.onclick = () => go("friends");
      if (window.SQ_FRIENDS && SQ_FRIENDS.onChallengeFinish)
        SQ_FRIENDS.onChallengeFinish(meta, quiz.answers || []);
    } else {
      if (correct / total >= 0.7) F.wins++;
      extra.style.display = "none"; extra.innerHTML = "";
      lastShareText = "ရွှေဉာဏ်စမ်း မှာ " + correct + "/" + total + " မှန်ပြီး " + score +
        " မှတ် ရခဲ့ပါတယ်။ သူငယ်ချင်းကုဒ်: " + F.friendCode;
      again.textContent = "နောက်တစ်ပွဲ ထပ်ကစားမယ်";
      again.onclick = startSolo;
    }
    if (window.SQ_AVATAR) SQ_AVATAR.setLastResult({
      title: mode === "challenge" || mode === "online-challenge" ? "စိန်ခေါ်မှု ရလဒ်"
        : "တစ်ယောက်တည်း ကစားပွဲ",
      scoreLine: mmNum(score) + " မှတ်",
      detailLine: "အဖြေမှန် " + mm(correct) + "/" + mm(total),
      text: lastShareText + "\nhttps://yanlinnaung98.github.io/Quiz/"
    });
    save(); renderAll();
  };
  function settleChallenge(rec) {
    if (rec.oppScore == null) return "";
    rec.result = rec.myScore > rec.oppScore ? "win" : rec.myScore < rec.oppScore ? "lose" : "draw";
    const fr = F.friends.find(f => f.code === rec.friendCode);
    if (fr && !rec.tallied) {
      rec.tallied = true;
      if (rec.result === "win") fr.w = (fr.w || 0) + 1;
      else if (rec.result === "lose") fr.l = (fr.l || 0) + 1;
      else fr.d = (fr.d || 0) + 1;
    }
    if (rec.result === "win" && !rec.winCounted) { rec.winCounted = true; F.wins++; }
    save();
    const opp = rec.friendName || "ပြိုင်ဘက်";
    return rec.result === "win" ? "အနိုင်ရပါတယ်။ ကျွန်တော် " + mmNum(rec.myScore) + " မှတ် · " + opp + " " + mmNum(rec.oppScore) + " မှတ်"
      : rec.result === "lose" ? "ရှုံးပါတယ်။ ကျွန်တော် " + mmNum(rec.myScore) + " မှတ် · " + opp + " " + mmNum(rec.oppScore) + " မှတ်"
      : "သရေကျပါတယ်။ နှစ်ယောက်လုံး " + mmNum(rec.myScore) + " မှတ်";
  }

  /* ---------- Friends screen (replaces placeholder) ---------- */
  const friendsScr = $("#s-friends");
  friendsScr.innerHTML = `
    <h1 class="pg">သူငယ်ချင်းများ</h1>
    <p class="sub">ကုဒ်ဖြင့် ချိတ်ဆက်ပြီး အချိန်မတူဘဲ စိန်ခေါ်ပြိုင်နိုင်ပါတယ်။ server အကောင့် sync မရှိသေးလို့ စာရင်းကို ဒီဖုန်းထဲမှာသာ သိမ်းထားပါတယ်။</p>
    <div class="roomcode"><b id="fxMyCode"></b><span>ကျွန်တော့် သူငယ်ချင်းကုဒ် · သူငယ်ချင်းကို ပို့ပေးရန်</span></div>
    <span id="roomCode" style="display:none"></span><!-- legacy: renderAll writes S.roomCode here -->
    <div class="fx-btnrow">
      <button class="fx-btn" id="fxCopyCode">ကုဒ် ကူးယူမယ်</button>
      <button class="fx-btn gold" id="fxShareCode">ကုဒ် မျှဝေမယ်</button>
    </div>
    <div class="sec">သူငယ်ချင်း ထည့်မယ်</div>
    <div class="fx-form">
      <input id="fxFriendName" placeholder="သူငယ်ချင်း အမည်" maxlength="24">
      <input id="fxFriendCode" placeholder="သူငယ်ချင်းကုဒ် (ဥပမာ SQ-AB12CD)" maxlength="16" autocapitalize="characters">
      <button class="fx-btn gold" id="fxAddFriend">ထည့်မယ်</button>
    </div>
    <div class="sec">ကျွန်တော့် သူငယ်ချင်းများ <span class="fx-dim">(ဒီဖုန်းထဲမှာသာ)</span></div>
    <div id="fxFriendList"></div>
    <div class="sec">စိန်ခေါ်မှု လက်ခံမယ်</div>
    <p class="sub" style="margin-top:0">သူငယ်ချင်း ပို့တဲ့ စိန်ခေါ်မှုကုဒ်ကို ရိုက်ထည့်ရင် မေးခွန်း ၁၀ ခုအတူတူ ဖြေရပါမယ်။ သူ့အမှတ် သိရင် တစ်ခါတည်း ထည့်ထားနိုင်ပါတယ်။</p>
    <div class="fx-form">
      <input id="fxAcceptCode" placeholder="စိန်ခေါ်မှုကုဒ် (ဥပမာ CH-AB12CD)" maxlength="16" autocapitalize="characters">
      <div class="fx-form2">
        <input id="fxAcceptName" placeholder="ပြိုင်ဘက် အမည် (မထည့်လည်းရ)" maxlength="24">
        <input id="fxAcceptScore" placeholder="ပြိုင်ဘက် အမှတ်" inputmode="numeric" maxlength="6">
      </div>
      <button class="fx-btn gold" id="fxAcceptBtn">လက်ခံပြီး ကစားမယ်</button>
    </div>
    <div class="sec">အမှတ် နှိုင်းယှဉ်မယ်</div>
    <p class="sub" style="margin-top:0">ကိုယ် ကစားပြီးသား စိန်ခေါ်မှုကုဒ်နဲ့ ပြိုင်ဘက် အမှတ်ကို ထည့်ရင် အနိုင်/အရှုံး ပြပေးပါမယ်။</p>
    <div class="fx-form">
      <div class="fx-form2">
        <input id="fxCmpCode" placeholder="စိန်ခေါ်မှုကုဒ်" maxlength="16" autocapitalize="characters">
        <input id="fxCmpScore" placeholder="ပြိုင်ဘက် အမှတ်" inputmode="numeric" maxlength="6">
      </div>
      <button class="fx-btn" id="fxCmpBtn">နှိုင်းယှဉ်မယ်</button>
      <div class="fx-verdict" id="fxCmpResult" style="display:none"></div>
    </div>
    <div class="sec">စိန်ခေါ်မှု မှတ်တမ်း</div>
    <div id="fxChallengeList"></div>
    <div class="fair"><b>အမှန်အတိုင်း ပြောရရင်</b> · အခုစနစ်က ကုဒ်ပို့/ကုဒ်ရိုက် ပုံစံသာ ဖြစ်ပြီး server ကနေ အလိုအလျောက် sync မလုပ်သေးပါ။ အကောင့်စနစ် လာမှ သူငယ်ချင်းစာရင်း ဖုန်းပြောင်းလည်း ဆက်ရှိနေပါမယ်။</div>`;
  function renderFriends() {
    $("#fxMyCode").textContent = F.friendCode;
    const list = $("#fxFriendList");
    list.innerHTML = F.friends.length ? F.friends.map((f, i) => `
      <div class="row"><span style="flex:1;min-width:0"><b>${esc(f.name)}</b>
        <span>${esc(f.code)} · အနိုင် ${mm(f.w || 0)} · အရှုံး ${mm(f.l || 0)} · သရေ ${mm(f.d || 0)}</span></span>
        <button class="buybtn" data-fx-challenge="${i}">စိန်ခေါ်မယ်</button>
        <button class="fx-del" data-fx-remove="${i}" aria-label="ဖယ်ရှားမယ်">✕</button></div>`).join("")
      : `<div class="count">သူငယ်ချင်း မရှိသေးပါ။ အပေါ်မှာ အမည်နဲ့ ကုဒ် ထည့်ပြီး စတင်ပါ။</div>`;
    $$("[data-fx-challenge]", list).forEach(b => b.onclick = () => {
      const f = F.friends[+b.dataset.fxChallenge]; if (!f) return;
      startSeeded("challenge", genCode("CH-", 6),
        { code: null, friendCode: f.code, friendName: f.name });
      quiz.meta.code = quiz.seed;
    });
    $$("[data-fx-remove]", list).forEach(b => b.onclick = () => {
      const f = F.friends[+b.dataset.fxRemove]; if (!f) return;
      F.friends.splice(+b.dataset.fxRemove, 1); save(); renderFriends();
      toast(f.name + " ကို စာရင်းက ဖယ်ရှားပြီးပါပြီ");
    });
    const cl = $("#fxChallengeList");
    cl.innerHTML = F.challenges.length ? F.challenges.slice(0, 6).map((c, i) => `
      <div class="row"><span style="flex:1;min-width:0"><b>${esc(c.code)}${c.friendName ? " · " + esc(c.friendName) : ""}</b>
        <span>ကျွန်တော် ${mmNum(c.myScore)} မှတ် (${mm(c.myCorrect)}/၁၀)${c.oppScore != null
          ? " · ပြိုင်ဘက် " + mmNum(c.oppScore) + " မှတ် · " +
            (c.result === "win" ? "အနိုင်" : c.result === "lose" ? "အရှုံး" : "သရေ")
          : " · ပြိုင်ဘက် အမှတ် စောင့်နေဆဲ"}</span></span>
        <button class="buybtn" data-fx-share-ch="${i}">မျှဝေ</button></div>`).join("")
      : `<div class="count">စိန်ခေါ်မှု မှတ်တမ်း မရှိသေးပါ။</div>`;
    $$("[data-fx-share-ch]", cl).forEach(b => b.onclick = () => {
      const c = F.challenges[+b.dataset.fxShareCh]; if (!c) return;
      shareText("ရွှေဉာဏ်စမ်း စိန်ခေါ်မှု\nကုဒ်: " + c.code + "\n" + S.name + " ရမှတ်: " +
        c.myScore + " မှတ် (" + c.myCorrect + "/10 မှန်)\n" +
        "ဒီကုဒ်ကို သူငယ်ချင်းများ စာမျက်နှာမှာ ရိုက်ထည့်ပြီး မေးခွန်းအတူတူ ဖြေကာ အမှတ် နှိုင်းယှဉ်ပါ။\nhttps://yanlinnaung98.github.io/Quiz/");
    });
  }
  $("#fxCopyCode").onclick = () => copyText(F.friendCode);
  $("#fxShareCode").onclick = () => shareText(
    "ရွှေဉာဏ်စမ်း မှာ ကျွန်တော့်ကို သူငယ်ချင်း ထည့်ပါ။\nအမည်: " + S.name + "\nသူငယ်ချင်းကုဒ်: " + F.friendCode + "\nhttps://yanlinnaung98.github.io/Quiz/");
  $("#fxAddFriend").onclick = () => {
    const name = $("#fxFriendName").value.trim();
    const code = $("#fxFriendCode").value.trim().toUpperCase();
    if (!name) { toast("သူငယ်ချင်း အမည် ရိုက်ထည့်ပါ"); return; }
    if (!/^[A-Z0-9-]{4,16}$/.test(code)) { toast("ကုဒ် ပုံစံ မမှန်ပါ — ဥပမာ SQ-AB12CD"); return; }
    if (code === F.friendCode) { toast("ကိုယ့်ကုဒ်ကိုယ် ထည့်လို့ မရပါ"); return; }
    if (F.friends.some(f => f.code === code)) { toast("ဒီသူငယ်ချင်း စာရင်းထဲမှာ ရှိပြီးသားပါ"); return; }
    F.friends.push({ code, name, w: 0, l: 0, d: 0 });
    $("#fxFriendName").value = ""; $("#fxFriendCode").value = "";
    save(); renderFriends(); toast(name + " ကို သူငယ်ချင်း ထည့်ပြီးပါပြီ");
  };
  $("#fxAcceptBtn").onclick = () => {
    const code = $("#fxAcceptCode").value.trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,16}$/.test(code)) { toast("စိန်ခေါ်မှုကုဒ် ပုံစံ မမှန်ပါ — ဥပမာ CH-AB12CD"); return; }
    const oppScore = $("#fxAcceptScore").value.trim();
    startSeeded("challenge", code, {
      code, friendName: $("#fxAcceptName").value.trim(),
      oppScore: oppScore === "" ? null : Math.max(0, parseInt(oppScore, 10) || 0)
    });
  };
  $("#fxCmpBtn").onclick = () => {
    const code = $("#fxCmpCode").value.trim().toUpperCase();
    const opp = $("#fxCmpScore").value.trim();
    const out = $("#fxCmpResult"); out.style.display = "block";
    const rec = F.challenges.find(c => c.code === code);
    if (!rec) { out.textContent = "ဒီကုဒ်နဲ့ ကိုယ် ကစားထားတဲ့ မှတ်တမ်း မရှိသေးပါ — အရင် «စိန်ခေါ်မှု လက်ခံမယ်» မှာ ကုဒ်ရိုက်ပြီး ကစားပါ။"; return; }
    if (opp === "") { out.textContent = "ပြိုင်ဘက် အမှတ် ရိုက်ထည့်ပါ။"; return; }
    rec.oppScore = Math.max(0, parseInt(opp, 10) || 0);
    out.textContent = settleChallenge(rec);
    save(); renderFriends();
  };

  /* ---------- Daily Tournament screen (v33: podium-first, no banner) ----------
     Yan 2026-12-19: no play banner/hero. Top of screen = Top 3 podium,
     below it the ranked list from #4 in order. Daily/weekly/season are
     tabs, each with its own podium + list. Play is one compact pill
     under the podium. Every row is real server data, no samples.
     Guests can view the boards; ranked play needs an account.
     Prize: correct x ◉20 (◉ ၂၀၀ အထိ), credited server-side. */
  const tourScr = $("#s-tour");
  tourScr.innerHTML = `
    <h1 class="pg">ပြိုင်ပွဲ</h1>
    <p class="sub tour-date" id="fxTourDate"></p>
    <div class="chips tour-tabs" id="fxTourTabs" role="tablist">
      <button class="sel" data-ttab="daily" role="tab">ယနေ့</button>
      <button data-ttab="weekly" role="tab">အပတ်စဉ်</button>
      <button data-ttab="season" role="tab">ရာသီ</button>
    </div>
    <div id="fxTourDaily">
      <div id="fxTourPodium"></div>
      <div class="tour-playrow">
        <button class="tour-playpill" id="fxTourBtn" disabled>ဖွင့်နေပါတယ်…</button>
        <span class="tour-playinfo" id="fxTourInfo"></span>
      </div>
      <p class="tour-state" id="fxTourState">အဆင့်ဇယား ဖွင့်နေပါတယ်…</p>
      <div id="fxTourMe"></div>
      <div class="sec tour-sec" id="fxTourListSec">အဆင့်လိုက် စာရင်း</div>
      <div id="fxTourBoard"></div>
      <p class="tour-note" id="fxTourNote"></p>
    </div>
    <div id="fxTourWeeklySlot" hidden></div>
    <div id="fxTourSeasonSlot" hidden></div>`;
  /* daily / weekly / season tabs — one board at a time, tidy */
  $$("#fxTourTabs [data-ttab]").forEach(b => b.onclick = () => {
    $$("#fxTourTabs [data-ttab]").forEach(x =>
      x.classList.toggle("sel", x === b));
    const tab = b.dataset.ttab;
    $("#fxTourDaily").hidden = tab !== "daily";
    $("#fxTourWeeklySlot").hidden = tab !== "weekly";
    $("#fxTourSeasonSlot").hidden = tab !== "season";
    if (window.SQ && SQ.v18 && SQ.v18.render) SQ.v18.render();
  });

  const tourServer = { status: "idle", data: null, error: "",
                       fetchedAt: 0, fetching: false };
  window.__sqTour = tourServer; /* v18 weekly section reads this */
  window.__sqFetchTour = () => fetchTourBoard(false);
  const tourSession = () => (window.SQ_ACCOUNT && SQ_ACCOUNT.session) || null;
  const tourApiBase = () => (window.SQ_ACCOUNT && SQ_ACCOUNT.apiBase()) || "";
  async function tourApi(action, body) {
    const base = tourApiBase();
    if (!base) throw new Error("offline_config");
    const ses = tourSession();
    const resp = await fetch(base + "/account/" + action, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign(
        ses ? { name: ses.name, token: ses.token }
            : { name: (S.name && S.name.trim().length >= 2) ? S.name : "ဧည့်သည်" },
        body || {}))
    });
    let data = {};
    try { data = await resp.json(); } catch (e) { /* ignore */ }
    data._status = resp.status;
    if (!resp.ok || data.ok === false) {
      const err = new Error(data.error || ("http_" + resp.status));
      err.data = data;
      throw err;
    }
    return data;
  }
  function tourTimeLeft() {
    /* Yangon = UTC+6:30; time until next Yangon midnight */
    const now = Date.now();
    const yangon = new Date(now + 6.5 * 3600 * 1000);
    const msIntoDay = ((yangon.getUTCHours() * 60 + yangon.getUTCMinutes()) * 60 +
      yangon.getUTCSeconds()) * 1000;
    const left = 24 * 3600 * 1000 - msIntoDay;
    const h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000);
    return "ယနေ့ ကုန်ရန် " + mm(h) + " နာရီ " + mm(m) + " မိနစ် ကျန်";
  }
  function tourThumb(r, cls) {
    if (!window.SQ_AVATAR) return "";
    return SQ_AVATAR.thumbHtml(r.me
      ? { me: true, name: r.name, version: r.avatarVersion, char: r.character || S.character, cls }
      : { name: r.name, version: r.avatarVersion, char: r.character, cls });
  }
  /* shared podium + ranked-list builders (daily/weekly/season) */
  function tourPodiumHtml(rows, subFn) {
    if (!rows.length) return "";
    const order = rows.length === 1 ? [0]
      : rows.length === 2 ? [1, 0] : [1, 0, 2];
    return `<div class="tour-podium count-${Math.min(rows.length, 3)}">` +
      order.map(i => {
        const r = rows[i];
        return `<div class="tour-pod pod-${i + 1}${r.me ? " me" : ""}">
          ${i === 0 ? `<span class="tour-crown" aria-hidden="true"><svg width="26" height="18" viewBox="0 0 24 16" fill="#ffd982"><path d="M2 14L0 4l6 4 6-7 6 7 6-4-2 10z"/></svg></span>` : ""}
          ${tourThumb(r, "sq-photo-pod")}
          <b class="tour-pod-name">${esc(r.name)}${r.me ? " (ကျွန်တော်)" : ""}</b>
          <span class="tour-pod-score">${mmNum(r.score)} မှတ်</span>
          <span class="tour-pod-sub">${subFn(r)}</span>
          <span class="tour-pod-step">${mm(i + 1)}</span>
        </div>`;
      }).join("") + `</div>`;
  }
  function tourListHtml(rows, me, subFn) {
    const rowHtml = r => `
      <div class="row lb-row${r.me ? " me" : ""}">
        <b class="lb-rank">${mm(r.rank)}</b>${tourThumb(r, "sq-photo-md")}
        <span class="lb-name"><b>${esc(r.name)}${r.me ? " (ကျွန်တော်)" : ""}</b><span>${subFn(r)}</span></span>
        <span class="sc">${mmNum(r.score)}</span></div>`;
    let html = rows.slice(3).map(rowHtml).join("");
    if (me && me.rank > rows.length) html += rowHtml(me);
    return html;
  }
  window.__sqTourPodium = tourPodiumHtml; /* weekly/season panes reuse */
  window.__sqTourList = tourListHtml;
  function tourStale(ms) {
    return !tourServer.fetching &&
      (tourServer.status === "idle" || Date.now() - tourServer.fetchedAt > ms);
  }
  async function fetchTourBoard(force) {
    if (tourServer.fetching) return tourServer.data;
    /* account.js loads after app.js: until it exists, stay idle
       instead of latching an error state at boot */
    if (!window.SQ_ACCOUNT) return tourServer.data;
    if (!tourApiBase()) {
      tourServer.status = tourServer.data ? "ready" : "error";
      tourServer.error = "offline_config";
      tourServer.fetchedAt = Date.now();
      if (current === "tour") renderTour();
      return tourServer.data;
    }
    if (!force && tourServer.data && Date.now() - tourServer.fetchedAt < 20000)
      return tourServer.data;
    tourServer.fetching = true;
    if (!tourServer.data) tourServer.status = "loading";
    try {
      const data = await tourApi("tournament-board", {});
      tourServer.data = data;
      tourServer.status = "ready";
      tourServer.error = "";
      /* keep the local record in step (home row / missions fallback) */
      if (data.attempt && data.attempt.status === "done" && data.daily.me) {
        F.tournament[data.date] = { score: data.daily.me.score,
          correct: data.daily.me.correct, prize: data.attempt.prize,
          rank: data.daily.me.rank };
        save();
      }
    } catch (e) {
      tourServer.status = tourServer.data ? "ready" : "error";
      tourServer.error = (e && e.message) || "network";
    } finally {
      tourServer.fetching = false;
      tourServer.fetchedAt = Date.now();
    }
    if (current === "tour") renderTour();
    if (current === "board") renderBoard();
    renderHomeTour();
    if (window.SQ && SQ.v18 && SQ.v18.render) SQ.v18.render();
    return tourServer.data;
  }
  function renderTour() {
    if (tourStale(30000)) fetchTourBoard(false);
    const data = tourServer.data;
    const ses = tourSession();
    const guest = !ses || (data && (data.guest || data.sessionExpired));
    const att = data && data.attempt;
    const daily = data && data.daily;
    const rows = daily ? daily.rows : [];
    $("#fxTourDate").textContent = "ယနေ့ · " + (data ? data.date : yangonToday()) +
      (daily ? " · ကစားပြီးသူ " + mmNum(daily.participants) + " ယောက်" : "");
    $("#fxTourInfo").textContent = "ဆု ◉ ၂၀၀ အထိ · " + tourTimeLeft();
    const stateEl = $("#fxTourState"), btn = $("#fxTourBtn");
    if (!data && tourServer.status === "error") {
      stateEl.textContent = "Server နဲ့ ချိတ်မရပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ။ အဆင့်ဇယားအတု မပြထားပါ။";
      btn.disabled = false; btn.textContent = "ထပ်ကြိုးစားမယ်";
      btn.onclick = () => fetchTourBoard(true);
    } else if (!data) {
      stateEl.textContent = "အဆင့်ဇယား ဖွင့်နေပါတယ်…";
      btn.disabled = true; btn.textContent = "ဖွင့်နေပါတယ်…";
      btn.onclick = null;
    } else if (guest) {
      stateEl.innerHTML = data.sessionExpired
        ? "အကောင့် session ကုန်သွားပါပြီ — ပြန်ဝင်ပြီးမှ ကစားနိုင်ပါမယ်။ အဆင့်ဇယားကိုတော့ ကြည့်နိုင်ပါတယ်။"
        : "အဆင့်ဇယားကို ကြည့်နိုင်ပါတယ်။ ကစားပြီး အဆင့်ဝင်ဖို့နဲ့ ဆုရဖို့ <b>အကောင့် လိုပါတယ်</b>။";
      btn.disabled = false; btn.textContent = "အကောင့်ဝင်ပြီး ကစားမယ်";
      btn.onclick = () => { toast("ပြိုင်ပွဲ ကစားဖို့ အကောင့် ဝင်ပါ (သို့) အသစ်ဖွင့်ပါ"); go("login"); };
    } else if (att.status === "done") {
      stateEl.innerHTML = "ယနေ့ ကစားပြီးပါပြီ · <b>" + mmNum(att.score) + " မှတ်</b> · အဖြေမှန် " +
        mm(att.correct) + "/၁၀ · ဆု ◉ " + mmNum(att.prize) +
        (att.prizeCredited ? " ရပြီးပါပြီ" : " ဝင်ရန် စောင့်နေပါတယ်") +
        (daily.me ? " · လက်ရှိ အဆင့် " + mm(daily.me.rank) + " / " + mmNum(daily.participants) : "");
      btn.disabled = true; btn.textContent = "ယနေ့ ကစားပြီး ✓";
      btn.onclick = null;
    } else if (att.status === "in_progress") {
      stateEl.innerHTML = "ယနေ့ ပြိုင်ပွဲ စထားပြီးပါပြီ · မေးခွန်း <b>" + mm(att.idx) +
        "/၁၀</b> ပြီးပြီ · " + mmNum(att.score) + " မှတ်။ ဆက်ကစားနိုင်ပါတယ် — လက်ရှိမေးခွန်း ဖွင့်ထားပြီးရင် အချိန်က ဆက်သွားနေပါတယ်။";
      btn.disabled = false; btn.textContent = "ဆက်ကစားမယ်";
      btn.onclick = startTourPlay;
    } else {
      stateEl.textContent = "လူတိုင်း ဒီနေ့အတွက် မေးခွန်းအတူတူ ရပါမယ်။ တစ်ကြိမ်သာ ကစားခွင့်ရှိပြီး အဖြေကို server က စစ်ပေးပါမယ်။";
      btn.disabled = false; btn.textContent = "ကစားမယ်";
      btn.onclick = startTourPlay;
    }
    /* compact own-rank strip — only when my row is not already
       visible in the ranked list below (top 3, beyond list, or
       not played yet). Never a banner. */
    const myRank = daily && daily.me ? daily.me.rank : null;
    const meInList = myRank && myRank > 3 && myRank <= rows.length;
    $("#fxTourMe").innerHTML = meInList ? "" : `
      <div class="tour-me">
        ${window.SQ_AVATAR ? SQ_AVATAR.badgeHtml({ me: true, char: S.character, cls: "sq-photo-md" }) : ""}
        <div class="tour-me-meta">
          <b>${esc(S.name)}</b>
          <span>${guest ? "ဧည့်သည် — အကောင့်ဝင်မှ အဆင့်ဝင်ပါမယ်"
            : att && att.status === "done"
              ? mmNum(att.score) + " မှတ် · အဖြေမှန် " + mm(att.correct) + "/၁၀ · ဆု ◉ " + mmNum(att.prize)
            : att && att.status === "in_progress"
              ? "ကစားနေဆဲ · မေးခွန်း " + mm(att.idx) + "/၁၀ ပြီးပြီ · " + mmNum(att.score) + " မှတ်"
            : "ယနေ့ မကစားရသေးပါ"}</span>
        </div>
        <span class="tour-me-rank">${myRank ? "အဆင့် " + mm(myRank) : "—"}</span>
      </div>`;
    /* podium on top, ranked list below: real server rows only */
    const podEl = $("#fxTourPodium"), boardEl = $("#fxTourBoard");
    const dailySub = r => "မှန် " + mm(r.correct) + "/၁၀";
    let listHtml = "";
    if (!data && tourServer.status === "error") {
      podEl.innerHTML = `<div class="count tour-empty">အဆင့်ဇယား ဖွင့်မရသေးပါ။<br>internet စစ်ပြီး «ထပ်ကြိုးစားမယ်» နှိပ်ပါ။</div>`;
    } else if (!data) {
      podEl.innerHTML = `<div class="count tour-empty">အဆင့်ဇယား ဖွင့်နေပါတယ်…</div>`;
    } else if (!rows.length) {
      podEl.innerHTML = `<div class="count tour-empty">ဒီနေ့ ဘယ်သူမှ မကစားရသေးပါ။<br>${guest
        ? "အကောင့်ဝင်ပြီး ပထမဆုံး ကစားသူ ဖြစ်လိုက်ပါ။"
        : "ပထမဆုံး ကစားပြီး အဆင့် ၁ ကို ယူလိုက်ပါ။"}</div>`;
    } else {
      podEl.innerHTML = tourPodiumHtml(rows, dailySub);
      listHtml = tourListHtml(rows, daily.me, dailySub);
      if (!listHtml)
        listHtml = `<div class="count tour-empty">ကစားသူ ${mm(rows.length)} ယောက်သာ ရှိသေးသည် — နောက်ထပ် ကစားလာရင် အဆင့်လိုက် ဒီမှာ ပေါ်လာပါမယ်။</div>`;
    }
    boardEl.innerHTML = listHtml;
    $("#fxTourListSec").style.display = listHtml ? "" : "none";
    $("#fxTourNote").textContent = data
      ? "အဆင့်ဇယားက server က အစစ်အမှန်ပါ · ကစားပြီးသူ " + mmNum(daily.participants) +
        " ယောက် · အဆင့်က လူထပ်ကစားလာရင် ပြောင်းနိုင်ပြီး နေ့ကုန်မှ အတည် ဖြစ်ပါမယ်။ အဆင့် ၁ အပိုဆု မရှိပါ — ဆုက အဖြေမှန် ၁ ခုလျှင် ◉ ၂၀ သာ ဖြစ်ပါတယ်။"
      : "";
  }
  setInterval(() => {
    const el = $("#fxTourInfo");
    if (el && $("#s-tour").classList.contains("on")) el.textContent = "ဆု ◉ ၂၀၀ အထိ · " + tourTimeLeft();
  }, 60000);

  /* ---------- server play flow (reuses the quiz screen look) ---------- */
  let tourPlay = null; /* {question, reveal, result, busy, fromAnswer} */
  function tourQuizShell(qid, idx, score, correct) {
    quiz = { qs: [{ id: qid }], idx: 0, score: score || 0, correct: correct || 0,
             locked: false, timeLeft: 0, timeTotal: 0, baseTotal: 0,
             mode: "tour-server", answers: [] };
    const life = document.querySelector(".life");
    if (life) life.style.display = "none"; /* no lifelines in ranked play */
  }
  async function startTourPlay() {
    if (!tourSession()) {
      toast("ပြိုင်ပွဲ ကစားဖို့ အကောင့် ဝင်ပါ (သို့) အသစ်ဖွင့်ပါ");
      go("login");
      return;
    }
    if (tourPlay && tourPlay.busy) return;
    tourPlay = tourPlay || {};
    tourPlay.busy = true;
    const btn = $("#fxTourBtn");
    if (btn && current === "tour") { btn.disabled = true; btn.textContent = "ဖွင့်နေပါတယ်…"; }
    try {
      const r = await tourApi("tournament-start", {});
      tourPlay.busy = false;
      if (r.done) { showTourResult(r.result, r.coins, false); return; }
      if (r.reveal) { showTourReveal(r.reveal, null); return; }
      if (r.question) { showTourQuestion(r.question); return; }
      toast("မေးခွန်း မရပါ — ထပ်ကြိုးစားပါ", "bad");
      fetchTourBoard(true);
    } catch (e) {
      tourPlay.busy = false;
      if (e.data && (e.data.error === "bad_token" || e.data.error === "no_account")) {
        toast("အကောင့် session ကုန်သွားပါပြီ — ပြန်ဝင်ပါ", "bad");
        go("login");
        return;
      }
      toast("Server နဲ့ ချိတ်မရပါ — internet စစ်ပြီး ထပ်ကြိုးစားပါ", "bad");
      if (current === "tour") renderTour();
    }
  }
  function showTourQuestion(q) {
    tourPlay = { question: q, reveal: null, result: null, busy: false };
    tourQuizShell(q.id, q.idx, q.scoreSoFar, q.correctSoFar);
    quiz.timeTotal = quiz.baseTotal = q.timeLimitSec;
    quiz.timeLeft = Math.max(0, q.remainingMs / 1000);
    quiz.endsAt = Date.now() + q.remainingMs;
    go("quiz");
    const cat = window.SQ_CATEGORIES.find(c => c.id === q.category);
    $("#quizCat").textContent = (cat ? cat.label : q.category) + " · " +
      (window.SQ_DIFFICULTY[q.difficulty] || "") + " · နေ့စဉ် ပြိုင်ပွဲ";
    $("#quizQ").textContent = q.q;
    $("#quizMeta").textContent = "ပြိုင်ပွဲ မေးခွန်း " + mm(q.idx + 1) + " / " + mm(q.total) +
      " · မြန်မြန်ဖြေရင် အမှတ်ပိုရမယ် · lifeline မသုံးရပါ";
    $("#quizScore").textContent = mmNum(q.scoreSoFar) + " မှတ်";
    $("#fb").textContent = ""; $("#fb").className = "";
    $("#quizExplain").style.display = "none";
    $("#nextQBtn").style.display = "none";
    $("#reportBtn").textContent = S.reported.includes(q.id)
      ? "report ပို့ပြီးပါပြီ" : "မေးခွန်းမှား report";
    $("#quizAns").innerHTML = q.choices.map((c, i) =>
      `<button data-tour-ans="${i}"><span class="k">${KEYS[i]}</span>${esc(c)}</button>`).join("");
    $$("#quizAns button").forEach(b => b.onclick = () =>
      answerTour(q.choices[+b.dataset.tourAns]));
    drawTimer();
    stopTimer();
    timerId = setInterval(() => {
      quiz.timeLeft = Math.max(0, (quiz.endsAt - Date.now()) / 1000);
      drawTimer();
      if (quiz.timeLeft <= 0) answerTour(null); /* server marks timeout */
    }, 100);
  }
  async function answerTour(choice) {
    if (!tourPlay || !tourPlay.question || tourPlay.busy) return;
    const q = tourPlay.question;
    tourPlay.busy = true;
    stopTimer();
    $$("#quizAns button").forEach(b => { b.disabled = true; });
    try {
      const r = await tourApi("tournament-answer", { idx: q.idx, choice });
      tourPlay.busy = false;
      if (r.alreadyDone) { showTourResult(r.result, r.coins, false); return; }
      showTourReveal(r.reveal, r.done ? { result: r.result, coins: r.coins } : null);
    } catch (e) {
      tourPlay.busy = false;
      /* response may have been lost after the server recorded the
         answer — resync from the server instead of guessing */
      toast("အဖြေ ပို့တာ မသေချာပါ — server ကနေ ပြန်စစ်နေပါတယ်", "bad");
      tourPlay.question = null;
      startTourPlay();
    }
  }
  function showTourReveal(reveal, final) {
    tourPlay = { question: null, reveal, result: final ? final.result : null,
                 coins: final ? final.coins : null, busy: false,
                 fromAnswer: !!final };
    tourQuizShell(reveal.id, reveal.idx, reveal.scoreSoFar, reveal.correctSoFar);
    quiz.locked = true;
    go("quiz");
    const cat = window.SQ_CATEGORIES.find(c => c.id === reveal.category);
    $("#quizCat").textContent = (cat ? cat.label : reveal.category) + " · " +
      (window.SQ_DIFFICULTY[reveal.difficulty] || "") + " · နေ့စဉ် ပြိုင်ပွဲ";
    $("#quizQ").textContent = reveal.q;
    $("#quizMeta").textContent = "ပြိုင်ပွဲ မေးခွန်း " + mm(reveal.idx + 1) + " / " + mm(reveal.total);
    $("#quizScore").textContent = mmNum(reveal.scoreSoFar) + " မှတ်";
    $("#quizAns").innerHTML = reveal.choices.map((c, i) => {
      const cls = c === reveal.correctChoice ? "right"
        : c === reveal.yourChoice ? "wrong" : "";
      const mark = cls === "right" ? '<span class="ans-mark">✓</span>' : cls === "wrong" ? '<span class="ans-mark">✗</span>' : "";
      return `<button data-tour-ans="${i}" class="${cls}" disabled><span class="k">${KEYS[i]}</span>${esc(c)}${mark}</button>`;
    }).join("");
    const fb = $("#fb");
    if (reveal.wasCorrect) {
      fb.textContent = "✓ မှန်ပါတယ်။ +" + mmNum(reveal.points) + " မှတ်";
      fb.className = ""; beep(880, 0.18); buzz(35, true);
    } else {
      fb.textContent = reveal.timedOut
        ? "✗ အချိန်ကုန်သွားပါပြီ။ အဖြေမှန်မှာ ✓ ပြထားပါတယ်။"
        : "✗ မှားပါတယ်။ အဖြေမှန်မှာ ✓ ပြထားပါတယ်။";
      fb.className = "bad"; beep(220, 0.25); buzz([70, 40, 70], true);
    }
    $("#quizExplainText").textContent = reveal.explanation;
    $("#quizExplain").style.display = "block";
    $("#reportBtn").textContent = S.reported.includes(reveal.id)
      ? "report ပို့ပြီးပါပြီ" : "မေးခွန်းမှား report";
    const next = $("#nextQBtn");
    next.textContent = final ? "ရလဒ် ကြည့်မယ် ›" : "နောက်မေးခွန်း ›";
    next.style.display = "block";
    /* reading the explanation costs no time: the next question's
       server clock starts only when it is issued on Next */
  }
  function showTourResult(result, coins, fromAnswer) {
    if (!result) { go("tour"); fetchTourBoard(true); return; }
    const today = result.date || yangonToday();
    F.tournament[today] = { score: result.score, correct: result.correct,
                            prize: result.prize, rank: result.rank };
    if (coins != null) S.coins = coins; /* server ledger is authoritative */
    if (fromAnswer) {
      /* local stats once, only for the finishing answer in this session
         (re-showing a done result must not double-count) */
      const xp = result.correct * 10 + 20;
      S.xp += xp; S.games++;
      S.correctTotal += result.correct; S.answeredTotal += result.total;
      if (result.score > S.bestScore) S.bestScore = result.score;
      S.missions.games++; S.missions.correct += result.correct;
      F.matches++;
      if (result.correct / result.total >= 0.7) F.wins++;
      if (S.v18) {
        const V = S.v18;
        if (V.countersDay && V.countersDay.date === today) {
          V.countersDay.games++; V.countersDay.correct += result.correct;
        }
        if (V.counters) { V.counters.games++; V.counters.correct += result.correct; }
        if (V.season && V.season.month === today.slice(0, 7) &&
            !V.season.tourDays.includes(today)) V.season.tourDays.push(today);
        if (V.weekly && !V.weekly.tourDates.includes(today)) {
          V.weekly.tourDates.push(today);
          if (V.counters) V.counters.tourDays = V.weekly.tourDates.length;
        }
      }
      tourPlay = Object.assign(tourPlay || {}, { xp });
    }
    quiz = { qs: new Array(result.total), idx: result.total - 1,
             score: result.score, correct: result.correct, locked: true,
             finished: true, mode: "tour-server", timeLeft: 0, timeTotal: 0 };
    save();
    go("result");
    const ratio = result.correct / result.total;
    $("#resultTitle").textContent = ratio === 1 ? "အကုန်မှန် ချန်ပီယံ"
      : ratio >= 0.7 ? "အရမ်းကောင်းပါတယ်" : ratio >= 0.4 ? "ကောင်းပါတယ်" : "ကြိုးစားထားပါတယ်";
    $("#resultSub").textContent = "နေ့စဉ် ပြိုင်ပွဲ · လက်ရှိ အဆင့် " + mm(result.rank || "—") +
      " / " + mmNum(result.participants) + " ယောက် · " + mmNum(result.score) + " မှတ်";
    $("#resultCorrect").textContent = mm(result.correct) + "/" + mm(result.total);
    $("#resultCoins").textContent = "+" + mmNum(result.prize);
    $("#resultXp").textContent = "+" + mmNum(fromAnswer && tourPlay ? (tourPlay.xp || 0) : 0);
    $("#resultSpeech").textContent = "အဆင့်က လူထပ်ကစားလာရင် ပြောင်းနိုင်ပါတယ် — နေ့ကုန်မှ အတည် ဖြစ်ပါမယ်။ မနက်ဖြန် မေးခွန်းအသစ် လာပါမယ်။";
    const extra = $("#fxResultExtra");
    extra.innerHTML = `<div class="fx-verdict">ပြိုင်ပွဲဆု ◉ ${mmNum(result.prize)} ` +
      (result.prizeCredited ? "server က ထည့်ပေးပြီးပါပြီ" : "ဝင်ရန် စောင့်နေပါတယ် — ပြိုင်ပွဲ စာမျက်နှာမှာ ပြန်စစ်ပါ") +
      ` (အဖြေမှန် ${mm(result.correct)} ခု × ◉ ၂၀) · အပတ်စဉ် အဆင့် ${mm(result.weeklyRank || "—")} / ${mmNum(result.weeklyParticipants)} ယောက် · ဒီနေ့ ထပ်ကစားခွင့် မရှိတော့ပါ။</div>`;
    extra.style.display = "block";
    lastShareText = "ရွှေဉာဏ်စမ်း နေ့စဉ် ပြိုင်ပွဲ (" + today + ")\n" + S.name + " — " +
      result.score + " မှတ် (" + result.correct + "/" + result.total + " မှန်) · အဆင့် " +
      result.rank + "/" + result.participants + " · ဆု ◉ " + result.prize + " ရခဲ့ပါတယ်။";
    if (window.SQ_AVATAR) SQ_AVATAR.setLastResult({
      title: "နေ့စဉ် ပြိုင်ပွဲ",
      scoreLine: mmNum(result.score) + " မှတ်",
      detailLine: "အဆင့် " + mm(result.rank || "—") + "/" + mmNum(result.participants) +
        " · အဖြေမှန် " + mm(result.correct) + "/" + mm(result.total),
      text: lastShareText + "\nhttps://yanlinnaung98.github.io/Quiz/"
    });
    const again = $("#playAgainBtn");
    again.textContent = "ပြိုင်ပွဲ စာမျက်နှာသို့";
    again.onclick = () => go("tour");
    tourPlay = null;
    fetchTourBoard(true);
  }
  /* quiz screen buttons: tournament flow takes over while active,
     solo/challenge behaviour is untouched otherwise */
  const _nextQ = $("#nextQBtn").onclick;
  $("#nextQBtn").onclick = () => {
    if (tourPlay && tourPlay.reveal) {
      if (tourPlay.result) {
        const r = tourPlay.result, c = tourPlay.coins, fa = tourPlay.fromAnswer;
        showTourResult(r, c, fa);
      } else startTourPlay();
      return;
    }
    if (_nextQ) _nextQ();
  };
  const _quitQ = $("#quitQuizBtn").onclick;
  $("#quitQuizBtn").onclick = () => {
    if (tourPlay) {
      /* leaving mid-attempt is safe: the server keeps the attempt and
         the current question clock keeps running */
      stopTimer();
      tourPlay = null;
      toast("ပြိုင်ပွဲက ထွက်လာပါပြီ — ဆက်ကစားလို့ ရပါတယ် (လက်ရှိမေးခွန်း အချိန် ဆက်သွားနေပါတယ်)");
      go("tour");
      fetchTourBoard(true);
      return;
    }
    if (_quitQ) _quitQ();
  };


  /* ---------- Settings screen (new, injected) ---------- */
  const settingsScr = document.createElement("section");
  settingsScr.className = "screen"; settingsScr.id = "s-settings";
  settingsScr.innerHTML = `
    <div class="top"><button class="backbtn" data-go="profile">‹ ပြန်</button><div><h1 class="pg">ဆက်တင်များ</h1></div></div>
    <div class="sec">အသံ</div>
    <button class="row fx-toggle" id="fxSetMusic"><span style="flex:1"><b>ဂီတ</b><span>Live Show နောက်ခံတီးလုံး</span></span><span class="sc" id="fxSetMusicState"></span></button>
    <button class="row fx-toggle" id="fxSetSfx"><span style="flex:1"><b>အသံအကျိုးသက်ရောက်မှု</b><span>အမှန်/အမှား အသံ၊ လက်ခုပ်သံ စသည်</span></span><span class="sc" id="fxSetSfxState"></span></button>
    <div class="sec">ထိတွေ့မှု</div>
    <button class="row fx-toggle" id="fxSetVibrate"><span style="flex:1"><b>တုန်ခါမှု</b><span>အဖြေမှန်/မှားတဲ့အခါ ဖုန်း တုန်ခါပေးမည်</span></span><span class="sc" id="fxSetVibrateState"></span></button>
    <div class="sec">ဘာသာစကား</div>
    <div class="row"><span style="flex:1"><b>မြန်မာ</b><span>အင်္ဂလိပ်ဘာသာ မကြာမီ လာပါမယ်</span></span><span class="sc">ရွေးထားသည်</span></div>
    <div class="fair"><b>မှတ်ချက်</b> · ဆက်တင်များကို ဒီဖုန်းထဲမှာသာ သိမ်းထားပါတယ်။ တုန်ခါမှုက ဖုန်း browser က ခွင့်ပြုမှ အလုပ်လုပ်ပါမယ်။</div>`;
  $("#mainNav").before(settingsScr);
  /* ---------- v32: Privacy + Terms (plain Burmese) ---------- */
  const privacyScr = document.createElement("section");
  privacyScr.className = "screen"; privacyScr.id = "s-privacy";
  privacyScr.innerHTML = `
    <div class="top"><button class="backbtn" data-go="profile">‹ ပြန်</button><div><h1 class="pg">ကိုယ်ရေးအချက်အလက်နှင့် စည်းကမ်းများ</h1></div></div>
    <div class="sec">ကျွန်ုပ်တို့ သိမ်းသော အချက်အလက်</div>
    <div class="fair">အကောင့်အမည်၊ PIN (လျှို့ဝှက်ကုဒ်အဖြစ်သာ သိမ်းသည်)၊ coin လက်ကျန်၊ ကစားမှတ်တမ်း၊ သူငယ်ချင်းစာရင်းနှင့် သင်တင်ထားသော profile ပုံကိုသာ သိမ်းပါတယ်။ ဖုန်းနံပါတ်၊ တည်နေရာနှင့် ဆက်သွယ်ရန်စာရင်းကို မယူပါ။</div>
    <div class="sec">Profile ပုံ</div>
    <div class="fair">တင်ထားသော profile ပုံသည် အကောင့်အမည်ဖြင့် <b>အများမြင်နိုင်ပါသည်</b> — lobby၊ အဆင့်ဇယားနှင့် chat တွင် ပေါ်ပါမည်။ မသင့်တော်သောပုံများကို အခြားကစားသူများ report လုပ်နိုင်ပြီး စီမံသူက ဖယ်ရှားနိုင်ပါသည်။ ကိုယ့်ပုံကို အချိန်မရွေး ပြန်ဖျက်နိုင်ပါသည်။</div>
    <div class="sec">Chat နှင့် အပြုအမူ</div>
    <div class="fair">ဆဲဆိုခြင်း၊ အနှောင့်အယှက်ပေးခြင်း၊ လိမ်လည်ခြင်း မပြုရပါ။ Live chat စာတိုင်းမှာ <b>report</b> နှင့် <b>block</b> ခလုတ် ရှိပါတယ် — block ထားသူရဲ့ chat ကိုယ့်မှာ မပေါ်တော့ဘဲ သူက ကိုယ့်ကို ရှာမတွေ့၊ သူငယ်ချင်း တောင်းဆိုမှု ပို့မရတော့ပါ။ Report လုပ်ထားသော စာကို စီမံသူက စစ်ဆေးပြီး ပုံ/အကောင့်ကို ကန့်သတ်/ဖယ်ရှားနိုင်ပါသည်။</div>
    <div class="sec">အကောင့် ဖျက်ခြင်း</div>
    <div class="fair">ပရိုဖိုင် → «အကောင့် / data ဖျက်ရန်» မှာ PIN နှင့် DELETE ရိုက်၍ အကောင့်ကို <b>အပြီးဖျက်</b>နိုင်ပါတယ် — coin၊ ပစ္စည်း၊ profile ပုံ၊ သူငယ်ချင်းနှင့် ပြိုင်ပွဲမှတ်တမ်းအားလုံး server က ဖယ်ရှားပြီး ပြန်ယူလို့ မရပါ။ ဧည့်သည်အဖြစ် ကစားရင် ဒီဖုန်းထဲက data ကိုသာ ဖျက်နိုင်ပါတယ်။ Web မှ ဖျက်နည်းကို <a href="delete-account.html">delete-account စာမျက်နှာ</a>မှာ ကြည့်ပါ။</div>
    <div class="sec">အသုံးပြုမှု စာရင်းအင်း (analytics)</div>
    <div class="fair">Game ကို တိုးတက်အောင် ပွဲစ၊ ပွဲပြီး၊ ထွက်သွားသည့်နေရာနှင့် error အရေအတွက်ကိုသာ <b>စုစုပေါင်း ကိန်းဂဏန်း</b>အဖြစ် မှတ်ပါတယ်။ အမည်၊ ဖုန်း ID၊ တည်နေရာ လုံးဝ မပါဝင်ဘဲ ဘယ်သူ ကစားသည်ကို ခွဲခြား၍ မရပါ။</div>
    <div class="sec">Coin အကြောင်း</div>
    <div class="fair">◉ coin သည် game အတွင်းသာ သုံးရသော အမှတ်ဖြစ်ပြီး <b>ငွေသားတန်ဖိုး မရှိပါ</b>၊ ပြန်ထုတ်ယူ၍ မရပါ။ လက်ရှိတွင် ငွေပေးချေမှု စနစ် ပိတ်ထားပါသည်။ အလှအပ ပစ္စည်းများသည် ကစားပွဲအနိုင်ရရန် အသာစီး မပေးပါ (pay-to-win မဟုတ်ပါ)။</div>
    <div class="sec">အကောင့် လုံခြုံရေး</div>
    <div class="fair">PIN နှင့် recovery code ကို သူတစ်ပါးအား မပြောပါနှင့်။ Recovery code ပျောက်လျှင် အကောင့် ပြန်ရရန် ခက်ခဲနိုင်ပါသည်။</div>
    <div class="sec">Error မှတ်တမ်း</div>
    <div class="fair">Game ပျက်ယွင်းမှု ပြင်ဆင်ရန် error အမည်/နေရာကိုသာ (ကိုယ်ရေးအချက်အလက် မပါ) server သို့ ပို့နိုင်ပါသည်။</div>
    <div class="sec">စည်းကမ်းများ အကျဉ်း</div>
    <div class="fair">အကောင့်တစ်ခုကို လူတစ်ဦးသာ သုံးပါ။ လိမ်လည် coin ရယူခြင်း၊ bot/script ဖြင့် အလိုအလျောက် ကစားခြင်း၊ သူတစ်ပါး အကောင့် ဝင်သုံးခြင်း မပြုရပါ။ စည်းကမ်းဖောက်ရင် coin/ပစ္စည်း ဖယ်ရှားခြင်း သို့မဟုတ် အကောင့် ပိတ်ခြင်းအထိ ဆောင်ရွက်နိုင်ပါတယ်။ မေးခွန်းအဖြေ မှားနေရင် မေးခွန်းအောက်က report ခလုတ်ဖြင့် အသိပေးပါ — စစ်ဆေးပြီး ပြင်/ဖယ်ပေးပါမယ်။</div>
    <div class="fair">ဤစာမျက်နှာသည် ရိုးရှင်းသော ရှင်းလင်းချက်ဖြစ်ပြီး ဥပဒေစာချုပ် မဟုတ်ပါ။ စည်းကမ်းများ ပြောင်းလဲပါက game အတွင်း အသိပေးပါမည်။</div>`;
  $("#mainNav").before(privacyScr);
  const privacyRow = $("#privacyRow");
  if (privacyRow) privacyRow.onclick = () => go("privacy");
  function renderSettings() {
    const on = v => v ? "ဖွင့်ထား" : "ပိတ်ထား";
    $("#fxSetMusicState").textContent = on(F.settings.music);
    $("#fxSetSfxState").textContent = on(F.settings.sfx);
    $("#fxSetVibrateState").textContent = on(F.settings.vibrate);
    [["#fxSetMusic", F.settings.music], ["#fxSetSfx", F.settings.sfx], ["#fxSetVibrate", F.settings.vibrate]]
      .forEach(([sel, v]) => $(sel).classList.toggle("fx-on", !!v));
  }
  const bindToggle = (sel, key, label) => {
    $(sel).onclick = () => {
      F.settings[key] = !F.settings[key];
      save(); applyAudio(); renderSettings(); renderAll();
      if (key === "sfx" && F.settings.sfx) beep(880, 0.15);
      if (key === "vibrate") buzz(35, true);
      toast(label + (F.settings[key] ? " ဖွင့်ထားပါပြီ" : " ပိတ်ထားပါပြီ"));
    };
  };
  bindToggle("#fxSetMusic", "music", "ဂီတ");
  bindToggle("#fxSetSfx", "sfx", "အသံအကျိုးသက်ရောက်မှု");
  bindToggle("#fxSetVibrate", "vibrate", "တုန်ခါမှု");
  /* profile ထဲက ဆက်တင် အဝင်ပေါက် */
  const setEntry = document.createElement("button");
  setEntry.className = "row"; setEntry.id = "fxSettingsEntry";
  setEntry.innerHTML = `<span style="flex:1"><b>ဆက်တင်များ အပြည့်အစုံ</b><span>ဂီတ · အသံ · တုန်ခါမှု · ဘာသာစကား</span></span><span class="sc">›</span>`;
  setEntry.onclick = () => go("settings");
  const soundRow = $("#soundRow");
  if (soundRow) soundRow.before(setEntry);

  /* ---------- Profile stats (injected grid) ---------- */
  const statsGrid = document.createElement("div");
  statsGrid.className = "stats fx-stats";
  statsGrid.innerHTML = `
    <div class="stat"><b id="fxStatMatches">၀</b><span>ကစားပွဲ စုစုပေါင်း</span></div>
    <div class="stat"><b id="fxStatWins">၀</b><span>အနိုင်ပွဲ</span></div>
    <div class="stat"><b id="fxStatWinRate">၀%</b><span>အနိုင်နှုန်း</span></div>
    <div class="stat"><b id="fxStatAnswered">၀</b><span>ဖြေပြီးမေးခွန်း</span></div>
    <div class="stat"><b id="fxStatCorrect">၀</b><span>အဖြေမှန်</span></div>
    <div class="stat"><b id="fxStatBest">၀</b><span>အကောင်းဆုံး Solo မှတ်</span></div>
    <div class="stat"><b id="fxStatDuel">၀-၀-၀</b><span>1v1 နိုင်-ရှုံး-သရေ</span></div>
    <div class="stat"><b id="fxStatPrivate">၀</b><span>ကိုယ်ပိုင်အခန်း အနိုင်</span></div>
    <div class="stat"><b id="fxStatSeason">—</b><span>ရာသီ တံဆိပ်</span></div>`;
  const profileStats = $("#s-profile .stats");
  if (profileStats) profileStats.after(statsGrid);
  const statsNote = document.createElement("p");
  statsNote.className = "sub fx-stats-note";
  statsNote.textContent = "အနိုင်ပွဲ = Solo/ပြိုင်ပွဲ ၇၀% နှင့်အထက် မှန်၊ စိန်ခေါ်မှု အနိုင်၊ Live ချန်ပီယံ။ 1v1 နဲ့ ကိုယ်ပိုင်အခန်း မှတ်တမ်းက server မှာ မှတ်ထားပြီး အကောင့်ဝင်မှ ပေါ်ပါမယ်။";
  statsGrid.after(statsNote);
  function renderProfileStats() {
    const m = F.matches || 0;
    $("#fxStatMatches").textContent = mmNum(m);
    $("#fxStatWins").textContent = mmNum(F.wins || 0);
    $("#fxStatWinRate").textContent = mm(m ? Math.round((F.wins || 0) / m * 100) : 0) + "%";
    $("#fxStatAnswered").textContent = mmNum(S.answeredTotal || 0);
    $("#fxStatCorrect").textContent = mmNum(S.correctTotal || 0) + " (" +
      mm(S.answeredTotal ? Math.round(S.correctTotal / S.answeredTotal * 100) : 0) + "%)";
    $("#fxStatBest").textContent = mmNum(S.bestScore || 0);
    const ss = S.serverStats || {};
    const duelEl = $("#fxStatDuel");
    if (duelEl) duelEl.textContent = mm(ss.duelWins || 0) + "-" + mm(ss.duelLosses || 0) + "-" + mm(ss.duelDraws || 0);
    const privEl = $("#fxStatPrivate");
    if (privEl) privEl.textContent = mmNum(ss.privateWins || 0);
    const seasonEl = $("#fxStatSeason");
    if (seasonEl) seasonEl.textContent =
      (window.SQ && SQ.v18 && SQ.v18.seasonBadge) ? SQ.v18.seasonBadge().name : "—";
    const g = $("#statGames"); if (g) g.textContent = mmNum(m);
  }

  /* ---------- share buttons: solo/challenge/tour result + live champion ---------- */
  const extraBox = document.createElement("div");
  extraBox.id = "fxResultExtra"; extraBox.style.display = "none";
  $("#shareBtn").before(extraBox);
  $("#shareBtn").textContent = "ရလဒ်ကတ် မျှဝေမယ်";
  $("#shareBtn").onclick = () => {
    if (window.SQ_AVATAR) { SQ_AVATAR.shareCard(); return; }
    shareText(lastShareText ||
      "ရွှေဉာဏ်စမ်း မှာ " + $("#resultCorrect").textContent + " မှန်ခဲ့ပါတယ်။ သူငယ်ချင်းကုဒ်: " + F.friendCode);
  };
  const liveShare = document.createElement("button");
  liveShare.className = "guestbtn"; liveShare.id = "fxLiveShareBtn";
  liveShare.textContent = "ရလဒ်ကို မျှဝေမယ်";
  liveShare.onclick = () => shareText("ရွှေဉာဏ်စမ်း ရှင်သန်ဉာဏ်စမ်း LIVE\n" +
    ($("#lvChampName").textContent || "ချန်ပီယံ") + " · " + ($("#lvChampSub").textContent || "") +
    "\nသူငယ်ချင်းကုဒ်: " + F.friendCode + "\nhttps://yanlinnaung98.github.io/Quiz/");
  const againBtn = $("#lvAgainBtn");
  if (againBtn) againBtn.before(liveShare);

  /* home mode cards: friends/tournament are real now — drop မကြာမီ tags */
  $$(".mode[data-go='friends'] .soon-tag, .mode[data-go='tour'] .soon-tag").forEach(t => t.remove());
  const fm = $(".mode[data-go='friends'] p"); if (fm) fm.textContent = "အမည်ရှာ · သူငယ်ချင်းထည့် · Online စိန်ခေါ်";

  /* ---------- live match stats + reveal vibration (poll SQ_LIVE view) ---------- */
  let lastLivePhase = "", lastRevealRound = -1;
  setInterval(() => {
    if (!window.SQ_LIVE || !SQ_LIVE.view) return;
    let v; try { v = SQ_LIVE.view(); } catch (e) { return; }
    if (!v) return;
    if (v.phase === "reveal" && v.round !== lastRevealRound && v.role === "player") {
      lastRevealRound = v.round;
      const me = (v.players || []).find(p => p.id === v.myId);
      if (me) buzz(me.alive ? 35 : [70, 40, 70]);
    }
    if (v.phase === "champion" && lastLivePhase !== "champion" && v.role === "player" && v.champion) {
      const key = (v.mode || "") + "-" + (v.matchId || 0) + "-" + (v.champion.winnerId || "");
      if (!F.liveCounted.includes(key)) {
        F.liveCounted.push(key);
        if (F.liveCounted.length > 40) F.liveCounted = F.liveCounted.slice(-40);
        F.matches++;
        if (v.champion.winnerId && v.champion.winnerId === v.myId) F.wins++;
        save(); renderProfileStats();
      }
    }
    lastLivePhase = v.phase;
  }, 800);

  /* ---------- navigation/render hooks ---------- */
  function renderHomeTour() {
    const el = $("#homeTourSub"); if (!el) return;
    if (tourStale(60000)) fetchTourBoard(false);
    const data = tourServer.data;
    if (!data) {
      el.textContent = tourServer.status === "error"
        ? "ဆု ◉ ၂၀၀ အထိ · အဆင့်ဇယား ဖွင့်မရသေး"
        : "ဆု ◉ ၂၀၀ အထိ · ဝင်ကြည့်ပါ";
      return;
    }
    const att = data.attempt || {};
    el.textContent = data.guest || data.sessionExpired || !data.attempt
      ? "ဆု ◉ ၂၀၀ အထိ · အကောင့်ဝင်ပြီး ကစားပါ"
      : att.status === "done"
      ? "ဆု ◉ ၂၀၀ အထိ · ယနေ့ " + mmNum(att.score) + " မှတ် · အဆင့် " +
        mm(data.daily && data.daily.me ? data.daily.me.rank : "—") + "/" + mmNum(data.daily ? data.daily.participants : 0)
      : att.status === "in_progress"
      ? "ဆု ◉ ၂၀၀ အထိ · ကစားနေဆဲ " + mm(att.idx) + "/၁၀ · ဆက်ကစားပါ"
      : "ဆု ◉ ၂၀၀ အထိ · မကစားရသေးပါ";
  }
  function renderFeatures() {
    if (current !== "quiz") {
      const life = document.querySelector(".life");
      if (life) life.style.display = "";
    }
    renderHomeTour();
    if (current === "friends") renderFriends();
    if (current === "tour") renderTour();
    if (current === "settings") renderSettings();
    renderProfileStats();
  }
  const _go = go;
  go = function (name) { _go(name); renderFeatures(); };
  const _renderAll = renderAll;
  renderAll = function () { _renderAll(); renderProfileStats(); renderHomeTour(); };
  if (window.SQ) {
    SQ.go = go; SQ.renderAll = renderAll;
    /* Step 2: server ရွေးပေးသော မေးခွန်း id များဖြင့် online challenge စသည်။
       အဖြေရွေးချယ်စရာအစဉ်ကို seed ဖြင့် shuffle လုပ်လို့ နှစ်ယောက်လုံး တူသည်။ */
    function startOnlineChallenge(questionIds, seed, meta) {
      const rnd = seedRng("online-" + seed);
      const byId = {};
      window.SQ_QUESTIONS.forEach(q => { byId[q.id] = q; });
      const qs = questionIds.map(id => byId[id]).filter(Boolean).map(q => {
        const order = seededShuffle(q.choices.map((c, i) => ({ c, ok: i === q.answer })), rnd);
        return { ...q, shuffled: order, answerIdx: order.findIndex(o => o.ok) };
      });
      if (!qs.length) { toast("မေးခွန်းများ မရပါ — ထပ်ကြိုးစားပါ"); return false; }
      quiz = { qs, idx: 0, score: 0, correct: 0, locked: false, used5050: false,
               usedTime: false, timeLeft: 0, timeTotal: 0, mode: "online-challenge",
               seed, meta: meta || {}, answers: [] };
      go("quiz"); showQuestion();
      toast("Online စိန်ခေါ်မှု စတင်ပါပြီ — မေးခွန်း ၁၀ ခု · lifeline မသုံးရပါ");
      return true;
    }
    SQ.features = { state: F, renderFriends, renderTour, renderSettings, shareText, seededQuestions, startOnlineChallenge,
      tour: { state: tourServer, fetchBoard: fetchTourBoard, start: startTourPlay } };
  }
  applyAudio();
  renderFeatures();
})();

/* ============================================================
   v18 features — Weekly tournament (local) · Extra daily/weekly
   missions · Cosmetics expansion (frames/bgs/entrance effects) ·
   Reported-question manager · Achievements/badges · PWA install
   Honest scope: missions/badges are LOCAL to this phone; weekly
   tournament standings (v30) are the REAL server board.
   Additive section: wraps finishSolo/pickQuestions/renderAll,
   injects sections into existing screens. State: S.v18.
   ============================================================ */
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : (d || 0); };

  /* ---------- Yangon week helpers (week starts Monday) ---------- */
  function isoAdd(iso, n) {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function weekStartOf(iso) {
    const d = new Date(iso + "T00:00:00Z");
    return isoAdd(iso, -((d.getUTCDay() + 6) % 7)); /* Mon=0 … Sun=6 */
  }
  const currentWeekStart = () => weekStartOf(yangonToday());
  const fmtDate = iso => { const p = String(iso).split("-"); return mm(+p[2]) + "/" + mm(+p[1]) + "/" + mm(p[0]); };

  /* ---------- v18 state (inside S, persisted by save()) ---------- */
  const isNewV18 = !S.v18 || typeof S.v18 !== "object";
  S.v18 = Object.assign({
    weekly: { weekStart: currentWeekStart(), totalScore: 0, days: {}, tourDates: [] },
    weeklyPrev: null,                 /* {weekStart,totalScore} of last finished week */
    counters: { date: yangonToday(), week: currentWeekStart(), games: 0, correct: 0,
                soloWins: 0, tourDays: 0, liveMatches: 0, challengeGames: 0 },   /* this WEEK */
    countersDay: { date: yangonToday(), games: 0, correct: 0, soloWins: 0,
                   liveMatches: 0, challengeGames: 0 },                          /* today */
    missionClaims: { day: { date: yangonToday(), ids: [] },
                     week: { week: currentWeekStart(), ids: [] } },
    ownedEntrance: ["none"], equippedEntrance: "none",
    mirrorFrame: null, mirrorBg: null, /* restore new frame/bg after reload (see cosmetics) */
    badges: {},                        /* { badgeId: {date} } */
    flags: { perfectSolo: false, liveChampion: false, liveMatchesTotal: 0 },
    guessStreak: 0, bestGuessStreak: 0,
    liveCounted: [], installed: false,
    season: { month: yangonToday().slice(0, 7), soloGames: 0, correct: 0,
              tourDays: [], claims: [] }
  }, S.v18 || {});
  const V = S.v18;
  V.weekly = Object.assign({ weekStart: currentWeekStart(), totalScore: 0, days: {}, tourDates: [] }, V.weekly);
  if (!V.weekly.days || typeof V.weekly.days !== "object") V.weekly.days = {};
  if (!Array.isArray(V.weekly.tourDates)) V.weekly.tourDates = [];
  V.weekly.totalScore = num(V.weekly.totalScore);
  V.counters = Object.assign({ date: yangonToday(), week: currentWeekStart(), games: 0, correct: 0,
    soloWins: 0, tourDays: 0, liveMatches: 0, challengeGames: 0 }, V.counters);
  V.countersDay = Object.assign({ date: yangonToday(), games: 0, correct: 0, soloWins: 0,
    liveMatches: 0, challengeGames: 0 }, V.countersDay);
  ["games", "correct", "soloWins", "tourDays", "liveMatches", "challengeGames"]
    .forEach(k => { V.counters[k] = num(V.counters[k]); });
  ["games", "correct", "soloWins", "liveMatches", "challengeGames"]
    .forEach(k => { V.countersDay[k] = num(V.countersDay[k]); });
  V.missionClaims = Object.assign({ day: { date: yangonToday(), ids: [] },
    week: { week: currentWeekStart(), ids: [] } }, V.missionClaims);
  V.missionClaims.day = Object.assign({ date: yangonToday(), ids: [] }, V.missionClaims.day);
  V.missionClaims.week = Object.assign({ week: currentWeekStart(), ids: [] }, V.missionClaims.week);
  if (!Array.isArray(V.missionClaims.day.ids)) V.missionClaims.day.ids = [];
  if (!Array.isArray(V.missionClaims.week.ids)) V.missionClaims.week.ids = [];
  if (!Array.isArray(V.ownedEntrance) || !V.ownedEntrance.length) V.ownedEntrance = ["none"];
  if (!V.badges || typeof V.badges !== "object") V.badges = {};
  V.flags = Object.assign({ perfectSolo: false, liveChampion: false, liveMatchesTotal: 0 }, V.flags);
  V.flags.liveMatchesTotal = num(V.flags.liveMatchesTotal);
  V.guessStreak = num(V.guessStreak); V.bestGuessStreak = num(V.bestGuessStreak);
  if (!Array.isArray(V.liveCounted)) V.liveCounted = [];
  V.season = Object.assign({ month: yangonToday().slice(0, 7), soloGames: 0,
    correct: 0, tourDays: [], claims: [] }, V.season);
  V.season.soloGames = num(V.season.soloGames); V.season.correct = num(V.season.correct);
  if (!Array.isArray(V.season.tourDays)) V.season.tourDays = [];
  if (!Array.isArray(V.season.claims)) V.season.claims = [];

  /* First v18 run: seed this week's total from daily-tour records already
     stored by v14 (past solo scores were never recorded per-day, so they
     cannot be recovered — weekly starts counting solo from now). */
  if (isNewV18 && S.feat && S.feat.tournament) {
    const ws = V.weekly.weekStart, we = isoAdd(ws, 6);
    Object.keys(S.feat.tournament).forEach(date => {
      const rec = S.feat.tournament[date];
      if (date >= ws && date <= we && rec && rec.score != null) {
        V.weekly.days[date] = (V.weekly.days[date] || 0) + num(rec.score);
        V.weekly.totalScore += num(rec.score);
        if (!V.weekly.tourDates.includes(date)) V.weekly.tourDates.push(date);
      }
    });
    V.counters.tourDays = V.weekly.tourDates.length;
  }

  /* ---------- period rollover (Yangon day / Monday week) ---------- */
  function ensurePeriods() {
    const today = yangonToday(), ws = weekStartOf(today);
    let changed = false;
    if (V.weekly.weekStart !== ws) {
      if (V.weekly.weekStart < ws)
        V.weeklyPrev = { weekStart: V.weekly.weekStart, totalScore: V.weekly.totalScore };
      V.weekly = { weekStart: ws, totalScore: 0, days: {}, tourDates: [] };
      changed = true;
    }
    if (V.counters.week !== ws) {
      V.counters = { date: today, week: ws, games: 0, correct: 0, soloWins: 0,
                     tourDays: V.weekly.tourDates.length, liveMatches: 0, challengeGames: 0 };
      changed = true;
    }
    if (V.countersDay.date !== today) {
      V.countersDay = { date: today, games: 0, correct: 0, soloWins: 0, liveMatches: 0, challengeGames: 0 };
      changed = true;
    }
    if (V.missionClaims.day.date !== today) { V.missionClaims.day = { date: today, ids: [] }; changed = true; }
    if (V.missionClaims.week.week !== ws) { V.missionClaims.week = { week: ws, ids: [] }; changed = true; }
    if (!V.season || V.season.month !== today.slice(0, 7)) {
      V.season = { month: today.slice(0, 7), soloGames: 0, correct: 0, tourDays: [], claims: [] };
      changed = true;
    }
    if (changed) save();
    return changed;
  }
  ensurePeriods();

  /* ============================================================
     3. Cosmetics expansion — new frames/backgrounds pushed into
     the existing arrays (indices stay single-digit for poseCode
     p#f#b#), entrance effects as a new shop category.
     NOTE: top-of-file sanitisation runs before this section and
     resets an unknown equippedFrame/Bg to gold/indigo on reload,
     so the equipped new frame/bg is mirrored in S.v18 and
     restored here after the push.
     ============================================================ */
  const NEW_FRAMES = [
    { id: "ruby", name: "ပတ္တမြားဘောင်", price: 500 },
    { id: "sapphire", name: "နီလာဘောင်", price: 650 },
    { id: "goldroyal", name: "ရွှေနန်းဘောင်", price: 900 }
  ];
  const NEW_BGS = [
    { id: "festival", name: "ပွဲတော်ည", price: 400 },
    { id: "nightmarket", name: "ညဈေး", price: 550 },
    { id: "dawn", name: "အရုဏ်ဦး", price: 700 }
  ];
  NEW_FRAMES.forEach(f => { if (!POSE_FRAMES.some(x => x.id === f.id)) POSE_FRAMES.push(f); });
  NEW_BGS.forEach(b => { if (!POSE_BGS.some(x => x.id === b.id)) POSE_BGS.push(b); });
  if (V.mirrorFrame && POSE_FRAMES.some(x => x.id === V.mirrorFrame) &&
      (S.ownedFrames || []).includes(V.mirrorFrame)) S.equippedFrame = V.mirrorFrame;
  if (V.mirrorBg && POSE_BGS.some(x => x.id === V.mirrorBg) &&
      (S.ownedBgs || []).includes(V.mirrorBg)) S.equippedBg = V.mirrorBg;

  const ENTRANCES = [
    { id: "none", name: "ပုံမှန် ဝင်ရောက်မှု", desc: "effect မပါဘဲ စင်ပေါ် တက်မည်", price: 0 },
    { id: "spotlight", name: "မီးမောင်း အလင်း", desc: "စင်တက်ချိန် မီးမောင်းအလင်း ကိုယ့်ပေါ် ကျမည်", price: 600 },
    { id: "confetti", name: "စက္ကူမှုန် ပွဲတော်", desc: "စင်တက်ချိန် ရောင်စုံ စက္ကူမှုန်များ ကျမည်", price: 700 },
    { id: "lantern", name: "မီးပုံးပျံ အလင်း", desc: "သီတင်းကျွတ် မီးပုံးအလင်းဖြင့် ဝင်လာမည်", price: 800 },
    { id: "goldrain", name: "ရွှေမိုး", desc: "ရွှေမှုန်များ မိုးရွာသလို ကျလာမည်", price: 1000 }
  ];
  if (!ENTRANCES.some(x => x.id === V.equippedEntrance)) V.equippedEntrance = "none";
  let tryEntrance = null;
  function applyEntranceBody() {
    ENTRANCES.forEach(e => document.body.classList.toggle(
      "v18-entrance-" + e.id, e.id === V.equippedEntrance));
  }

  /* entrance shop section, injected into #s-shop after the pose grid */
  const entranceBox = document.createElement("div");
  entranceBox.id = "v18EntranceShop";
  const poseGrid = $("#poseGrid");
  if (poseGrid) poseGrid.after(entranceBox);
  else { const shop = $("#s-shop"); if (shop) shop.appendChild(entranceBox); }

  function renderEntranceShop() {
    if (!entranceBox.isConnected) return;
    const sel = ENTRANCES.find(x => x.id === (tryEntrance || V.equippedEntrance)) || ENTRANCES[0];
    entranceBox.innerHTML = `
      <div class="sec">စင်တက် effect (Entrance)</div>
      <div class="v18-entrance-preview v18-entrance-fx-${sel.id}">
        <img src="${myChar().img}" alt="">
        <span class="v18-entrance-preview-name">${esc(S.name)}</span>
        <span class="v18-entrance-preview-tag">${sel.id === V.equippedEntrance ? "တပ်ထားသည်" : "စမ်းကြည့်နေသည်"}</span>
      </div>
      <div class="v18-entrance-grid">${ENTRANCES.map(e => {
        const owned = V.ownedEntrance.includes(e.id), equipped = V.equippedEntrance === e.id;
        const btn = equipped ? "တပ်ထားသည်" : owned ? "တပ်မယ်" : "◉ " + mmNum(e.price);
        return `<div class="v18-entrance-item ${equipped ? "v18-entrance-sel" : ""} ${sel.id === e.id ? "v18-entrance-trying" : ""}" data-v18-entrance-try="${e.id}">
          <div class="v18-entrance-ph v18-entrance-fx-${e.id}"><img src="${myChar().img}" alt=""></div>
          <div class="v18-entrance-name">${e.name}</div>
          <div class="v18-entrance-desc">${e.desc}</div>
          <button class="v18-entrance-buy ${equipped ? "v18-entrance-own" : ""}" data-v18-entrance-buy="${e.id}">${btn}</button>
        </div>`;
      }).join("")}</div>
      <p class="sub v18-note">စင်တက် effect က Live Show lobby နဲ့ စင်မြင့်မှာ ကိုယ့် character ဝင်လာချိန် ပြပါမယ်။ အလှအပအတွက်သာ ဖြစ်ပြီး ကစားရာမှာ အသာစီး မရပါ။</p>`;
    $$("[data-v18-entrance-try]", entranceBox).forEach(el => el.onclick = () => {
      tryEntrance = el.dataset.v18EntranceTry; renderEntranceShop();
    });
    $$("[data-v18-entrance-buy]", entranceBox).forEach(b => b.onclick = ev => {
      ev.stopPropagation();
      const e = ENTRANCES.find(x => x.id === b.dataset.v18EntranceBuy); if (!e) return;
      tryEntrance = e.id;
      if (!V.ownedEntrance.includes(e.id)) {
        if (S.coins < e.price) { toast("coin မလုံလောက်ပါ — စမ်းပြထားပါတယ်"); renderEntranceShop(); return; }
        S.coins -= e.price; V.ownedEntrance.push(e.id);
        toast(e.name + " ဝယ်ပြီးပါပြီ");
      }
      V.equippedEntrance = e.id; save(); applyEntranceBody(); renderAll();
      toast(e.name + " တပ်ထားပါပြီ — Live lobby မှာ ပေါ်ပါမယ်");
    });
  }

  /* ============================================================
     1. Weekly tournament (v30) — REAL server board: sum of daily
     tournament scores Mon-Sun (Yangon week), from the same
     tournament-board payload as the daily board (window.__sqTour).
     No sample players; Solo scores do not count here.
     ============================================================ */
  const weeklyBox = document.createElement("div");
  weeklyBox.id = "v18Weekly";
  (function mountWeekly() {
    const slot = $("#fxTourWeeklySlot");
    if (slot) { slot.appendChild(weeklyBox); return; }
    const tour = $("#s-tour"); if (tour) tour.appendChild(weeklyBox);
  })();

  const DAY_NAMES = ["တနင်္လာ", "အင်္ဂါ", "ဗုဒ္ဓဟူး", "ကြာသပတေး", "သောကြာ", "စနေ", "တနင်္ဂနွေ"];
  function renderWeekly() {
    if (!weeklyBox.isConnected) return;
    ensurePeriods();
    const tour = window.__sqTour || {};
    const data = tour.data;
    const weekly = data && data.weekly;
    const ws = weekly ? weekly.weekStart : V.weekly.weekStart;
    const we = weekly ? weekly.weekEnd : isoAdd(ws, 6);
    const today = yangonToday();
    const me = weekly && weekly.me;
    const rows = weekly ? weekly.rows : [];
    const myDays = (me && me.myDays) || {};
    const subFn = r => "အဖြေမှန် " + mm(r.correct) + " · ကစားပြီး " + mm(r.days || 0) + " ရက်";
    let body;
    if (!data && tour.status === "error") {
      body = `<div class="count tour-empty">အပတ်စဉ် အဆင့်ဇယား ဖွင့်မရသေးပါ — internet စစ်ပါ။<br><button class="retrybtn" data-sq-retry-tour type="button">ထပ်ကြိုးစားမယ်</button></div>`;
    } else if (!data) {
      body = `<div class="count tour-empty">အပတ်စဉ် အဆင့်ဇယား ဖွင့်နေပါတယ်…</div>`;
    } else if (!rows.length) {
      body = `<div class="count tour-empty">ဒီအပတ် ဘယ်သူမှ ပြိုင်ပွဲ မကစားရသေးပါ။<br>နေ့စဉ် ပြိုင်ပွဲ ကစားရင် အမှတ် ဒီမှာ စုလာပါမယ်။</div>`;
    } else {
      const list = window.__sqTourList(rows, me, subFn);
      body = window.__sqTourPodium(rows,
        r => "မှန် " + mm(r.correct) + " · " + mm(r.days || 0) + " ရက်") +
        (list ? `<div class="sec tour-sec">အဆင့်လိုက် စာရင်း</div>` + list : "");
    }
    weeklyBox.innerHTML = `
      <p class="tour-pane-sub">${fmtDate(ws)} – ${fmtDate(we)} · နေ့စဉ် ပြိုင်ပွဲ အမှတ်များ စုပေါင်း (Solo မပါ)${weekly ? " · ပါဝင်သူ " + mmNum(weekly.participants) + " ယောက်" : ""}${me ? " · ကျွန်တော် " + mmNum(me.score) + " မှတ် · အဆင့် " + mm(me.rank) + " · ကစားပြီး " + mm(me.days) + " ရက်" : ""}</p>
      <div class="v18-week-days">${DAY_NAMES.map((dn, i) => {
        const date = isoAdd(ws, i), sc = myDays[date] || 0;
        return `<span class="v18-week-day ${date === today ? "v18-week-today" : ""} ${sc > 0 ? "v18-week-played" : ""}"><b>${dn}</b>${sc > 0 ? mmNum(sc) : "—"}</span>`;
      }).join("")}</div>
      ${body}
      <p class="tour-note">အပတ်စဉ် အဆင့်ဇယားက server က အစစ်အမှန်ပါ — တနင်္လာနေ့ကနေ တနင်္ဂနွေနေ့အထိ နေ့စဉ် ပြိုင်ပွဲ အမှတ်များကို စုထားပါတယ်။ တနင်္လာနေ့ အပတ်အသစ် စပါမယ်။</p>`;
  }


  /* ============================================================
     v30 Season — ONE clean card under the weekly board (no extra
     banner): monthly missions (local counters, account-synced),
     season badge tier from the REAL server season score, and the
     server season leaderboard (daily tournament month sum).
     ============================================================ */
  const seasonBox = document.createElement("div");
  seasonBox.id = "v30Season";
  (function mountSeason() {
    const slot = $("#fxTourSeasonSlot");
    if (slot) { slot.appendChild(seasonBox); return; }
    weeklyBox.after(seasonBox);
  })();
  const SEASON_MISSIONS = [
    { id: "season-solo-10", name: "Solo ၁၀ ပွဲ ကစားပါ", target: 10, reward: 200,
      get: () => V.season.soloGames, unit: "ပွဲ" },
    { id: "season-correct-100", name: "Solo အဖြေမှန် ၁၀၀ ခု ရပါ", target: 100, reward: 300,
      get: () => V.season.correct, unit: "ခု" },
    { id: "season-tour-5", name: "နေ့စဉ် ပြိုင်ပွဲ ၅ ရက် ကစားပါ", target: 5, reward: 400,
      get: () => Math.max(V.season.tourDays.length,
        (((window.__sqTour || {}).data || {}).season || {}).me
          ? __sqTour.data.season.me.days || 0 : 0), unit: "ရက်" },
    { id: "season-duel-3", name: "Live 1v1 ၃ ပွဲ နိုင်ပါ", target: 3, reward: 300,
      get: () => (S.serverStats || {}).duelWins || 0, unit: "ပွဲ" },
    { id: "season-private-1", name: "ကိုယ်ပိုင်အခန်းပွဲ ချန်ပီယံ ဖြစ်ပါ", target: 1, reward: 300,
      get: () => (S.serverStats || {}).privateWins || 0, unit: "ပွဲ" }
  ];
  function seasonBadge() {
    const data = (window.__sqTour || {}).data;
    const score = data && data.season && data.season.me ? data.season.me.score : 0;
    if (score >= 15000) return { name: "စိန်", score };
    if (score >= 8000) return { name: "ရွှေ", score };
    if (score >= 3000) return { name: "ငွေ", score };
    if (score > 0) return { name: "ကြေး", score };
    return { name: "—", score: 0 };
  }
  function renderSeason() {
    if (!seasonBox.isConnected) return;
    ensurePeriods();
    const tour = window.__sqTour || {};
    const data = tour.data;
    const season = data && data.season;
    const me = season && season.me;
    const rows = season ? season.rows : [];
    const badge = seasonBadge();
    const monthLabel = V.season.month || yangonToday().slice(0, 7);
    const missionsHtml = SEASON_MISSIONS.map(m => {
      const cur = Math.min(m.get(), m.target);
      const done = cur >= m.target;
      const claimed = V.season.claims.includes(m.id);
      return `<div class="row season-mission">
        <span class="season-mission-meta"><b>${m.name}</b>
        <span>${mm(cur)} / ${mm(m.target)} ${m.unit} · ဆု ◉ ${mmNum(m.reward)}</span>
        <span class="season-bar"><i style="width:${Math.round(cur / m.target * 100)}%"></i></span></span>
        ${claimed ? `<span class="sc">ရပြီး ✓</span>`
          : done ? `<button class="buybtn" data-season-claim="${m.id}">ဆု ယူမယ်</button>`
          : `<span class="sc">${mm(Math.round(cur / m.target * 100))}%</span>`}
      </div>`;
    }).join("");
    const subFn = r => "အဖြေမှန် " + mm(r.correct) + " · ကစားပြီး " + mm(r.days || 0) + " ရက်";
    let boardHtml;
    if (!data) {
      boardHtml = `<div class="count tour-empty">${tour.status === "error"
        ? 'ရာသီ အဆင့်ဇယား ဖွင့်မရသေးပါ — internet စစ်ပါ။<br><button class="retrybtn" data-sq-retry-tour type="button">ထပ်ကြိုးစားမယ်</button>' 
        : "ရာသီ အဆင့်ဇယား ဖွင့်နေပါတယ်…"}</div>`;
    } else if (!rows.length) {
      boardHtml = `<div class="count tour-empty">ဒီရာသီ ဘယ်သူမှ ပြိုင်ပွဲ မကစားရသေးပါ။</div>`;
    } else {
      const list = window.__sqTourList(rows, me, subFn);
      boardHtml = window.__sqTourPodium(rows,
        r => "မှန် " + mm(r.correct) + " · " + mm(r.days || 0) + " ရက်") +
        (list ? `<div class="sec tour-sec">အဆင့်လိုက် စာရင်း</div>` + list : "");
    }
    seasonBox.innerHTML = `
      <p class="tour-pane-sub">ရာသီ · ${esc(monthLabel)} · တစ်လတာ နေ့စဉ် ပြိုင်ပွဲ အမှတ်များ စုပေါင်း${badge.name !== "—" ? " · ကျွန်တော့် တံဆိပ် " + badge.name + " · " + mmNum(badge.score) + " မှတ်" : me ? " · ကျွန်တော် " + mmNum(me.score) + " မှတ် · အဆင့် " + mm(me.rank) : ""} · တံဆိပ် ကြေး/ငွေ/ရွှေ/စိန်</p>
      ${boardHtml}
      <div class="sec tour-sec">ရာသီ တာဝန်များ · ${mm(V.season.claims.length)}/${mm(SEASON_MISSIONS.length)} ပြီး</div>
      ${missionsHtml}
      <p class="tour-note">ရာသီ အဆင့်ဇယားက server က အစစ်အမှန်ပါ — လကုန်ရင် ရာသီအသစ် စပါမယ်။ တာဝန်များက ဒီဖုန်းမှာ မှတ်ပြီး အကောင့်နဲ့ sync လုပ်ပါတယ်။</p>`;
    $$("[data-season-claim]", seasonBox).forEach(b => b.onclick = () => {
      const m = SEASON_MISSIONS.find(x => x.id === b.dataset.seasonClaim);
      if (!m || V.season.claims.includes(m.id) || m.get() < m.target) return;
      V.season.claims.push(m.id);
      S.coins += m.reward;
      save(); renderAll(); checkAchievements();
      toast("ရာသီ တာဝန် ဆု ◉ " + mmNum(m.reward) + " ရပါပြီ");
    });
  }

  /* ============================================================
     2. Missions expansion — extra daily + weekly missions,
     injected into #s-daily after the existing #missions list.
     ============================================================ */
  const DAILY_MISSIONS_V18 = [
    { id: "d-solowin", name: "Solo တစ်ပွဲ ၇၀% နှင့်အထက် မှန်အောင် ကစားပါ", target: 1,
      get: () => V.countersDay.soloWins, reward: 100, unit: "ပွဲ" },
    { id: "d-challenge", name: "သူငယ်ချင်း စိန်ခေါ်မှု တစ်ပွဲ ကစားပါ", target: 1,
      get: () => V.countersDay.challengeGames, reward: 80, unit: "ပွဲ" },
    { id: "d-live", name: "Live ပွဲ တစ်ပွဲ အဆုံးထိ ပါဝင်ပါ", target: 1,
      get: () => V.countersDay.liveMatches, reward: 120, unit: "ပွဲ" }
  ];
  const WEEKLY_MISSIONS_V18 = [
    { id: "w-games10", name: "ဒီအပတ် ၁၀ ပွဲ ကစားပါ", target: 10,
      get: () => V.counters.games, reward: 300, unit: "ပွဲ" },
    { id: "w-correct50", name: "ဒီအပတ် အဖြေမှန် ၅၀ ခု ရပါ", target: 50,
      get: () => V.counters.correct, reward: 300, unit: "ခု" },
    { id: "w-tour3", name: "နေ့စဉ် ပြိုင်ပွဲ ၃ ရက် ကစားပါ", target: 3,
      get: () => V.counters.tourDays, reward: 250, unit: "ရက်" },
    { id: "w-live1", name: "Live ပွဲ တစ်ပွဲ အဆုံးထိ ပါဝင်ပါ", target: 1,
      get: () => V.counters.liveMatches, reward: 200, unit: "ပွဲ" }
  ];
  const missionsBox = document.createElement("div");
  missionsBox.id = "v18Missions";
  (function mountMissions() {
    const m = $("#missions");
    if (m) m.after(missionsBox);
    else { const d = $("#s-daily"); if (d) d.appendChild(missionsBox); }
  })();

  function missionRows(list, claimedIds, scope) {
    return list.map(m => {
      const cur = Math.min(m.get(), m.target), done = cur >= m.target;
      const claimed = claimedIds.includes(m.id);
      const pct = Math.round(cur / m.target * 100);
      const act = claimed ? `<span class="sc">ယူပြီးပြီ</span>`
        : done ? `<button class="buybtn" data-v18-mission="${scope}:${m.id}">◉ ${mmNum(m.reward)} ယူမယ်</button>`
        : `<span class="sc">◉ ${mmNum(m.reward)}</span>`;
      return `<div class="row mission v18-mission"><span class="v18-flex"><b>${m.name}</b>
        <span>${mm(cur)} / ${mm(m.target)} ${m.unit} ပြီးပြီ</span>
        <div class="bar"><i style="width:${pct}%"></i></div></span>${act}</div>`;
    }).join("");
  }
  function renderMissionsV18() {
    if (!missionsBox.isConnected) return;
    ensurePeriods();
    missionsBox.innerHTML = `
      <div class="sec">ဒီနေ့ တာဝန် အပိုများ</div>
      ${missionRows(DAILY_MISSIONS_V18, V.missionClaims.day.ids, "day")}
      <div class="sec">အပတ်စဉ် တာဝန်များ <span class="v18-dim">(တနင်္လာနေ့ ပြန်စသည် · ${fmtDate(V.weekly.weekStart)} – ${fmtDate(isoAdd(V.weekly.weekStart, 6))})</span></div>
      ${missionRows(WEEKLY_MISSIONS_V18, V.missionClaims.week.ids, "week")}`;
    $$("[data-v18-mission]", missionsBox).forEach(b => b.onclick = () => {
      ensurePeriods();
      const parts = b.dataset.v18Mission.split(":");
      const scope = parts[0], id = parts[1];
      const list = scope === "day" ? DAILY_MISSIONS_V18 : WEEKLY_MISSIONS_V18;
      const claims = scope === "day" ? V.missionClaims.day : V.missionClaims.week;
      const m = list.find(x => x.id === id);
      if (!m || claims.ids.includes(id) || m.get() < m.target) return;
      claims.ids.push(id); S.coins += m.reward; save(); renderAll();
      toast("တာဝန်ဆု ◉ " + mmNum(m.reward) + " ရပါပြီ");
    });
  }

  /* ============================================================
     4. Question report — manager in settings + reported
     questions excluded from Solo picks (seeded challenge/tour
     sets stay untouched so both players get the same questions).
     ============================================================ */
  const _pickQuestions = pickQuestions;
  pickQuestions = function () {
    const reported = new Set(S.reported || []);
    if (!reported.size) return _pickQuestions();
    const all = window.SQ_QUESTIONS.filter(q => !reported.has(q.id));
    if (!all.length) return _pickQuestions(); /* everything reported: fall back */
    let pool = all.filter(q => (soloCat === "all" || q.category === soloCat) &&
                               (soloDiff === "all" || q.difficulty === soloDiff));
    let picked = shuffle(pool).slice(0, soloCount);
    if (picked.length < soloCount) {
      const rest = shuffle(all.filter(q => !picked.includes(q) &&
        (soloCat === "all" || q.category === soloCat)));
      picked = picked.concat(rest.slice(0, soloCount - picked.length));
    }
    if (picked.length < soloCount) {
      const rest = shuffle(all.filter(q => !picked.includes(q)));
      picked = picked.concat(rest.slice(0, soloCount - picked.length));
    }
    if (picked.length < soloCount) { /* not enough unreported: top up */
      const rest = shuffle(window.SQ_QUESTIONS.filter(q => !picked.includes(q)));
      picked = picked.concat(rest.slice(0, soloCount - picked.length));
    }
    return shuffle(picked).map(q => {
      const order = shuffle(q.choices.map((c, i) => ({ c, ok: i === q.answer })));
      return { ...q, shuffled: order, answerIdx: order.findIndex(o => o.ok) };
    });
  };

  const reportedBox = document.createElement("div");
  reportedBox.id = "v18Reported";
  (function mountReported() {
    const scr = $("#s-settings") || $("#s-profile");
    if (scr) scr.appendChild(reportedBox);
  })();
  function renderReported() {
    if (!reportedBox.isConnected) return;
    const ids = Array.isArray(S.reported) ? S.reported : [];
    const byId = {};
    (window.SQ_QUESTIONS || []).forEach(q => { byId[q.id] = q; });
    const catLabel = id => {
      const c = (window.SQ_CATEGORIES || []).find(x => x.id === id);
      return c ? c.label : id;
    };
    reportedBox.innerHTML = `
      <div class="sec">report လုပ်ထားသော မေးခွန်းများ <span class="v18-dim">(${mm(ids.length)} ခု)</span></div>
      ${ids.length ? ids.map(id => {
        const q = byId[id];
        return `<div class="row v18-reported-row"><span class="v18-flex">
          <b>${q ? esc(q.q) : "မေးခွန်း အမှတ် " + mm(id)}</b>
          <span>${q ? esc(catLabel(q.category)) + " · " : ""}အမှတ် ${mm(id)} · Solo မှာ ဖယ်ထားသည်</span></span>
          <button class="buybtn v18-unreport" data-v18-unreport="${id}">ပြန်ထည့်မယ်</button></div>`;
      }).join("")
      : `<div class="count">report လုပ်ထားတဲ့ မေးခွန်း မရှိသေးပါ။<br>ကစားနေရင်း မေးခွန်းမှားတွေ့ရင် «မေးခွန်းမှား report» နှိပ်ပါ။</div>`}
      <p class="sub v18-note">report လုပ်ထားတဲ့ မေးခွန်းတွေကို Solo ကစားပွဲမှာ မပြတော့ပါ။ သူငယ်ချင်း စိန်ခေါ်မှုနဲ့ နေ့စဉ် ပြိုင်ပွဲမှာတော့ လူတိုင်း မေးခွန်းအတူတူ ရဖို့ တရားမျှတမှုအရ မဖယ်ထားပါ။ «ပြန်ထည့်မယ်» နှိပ်ရင် Solo မှာ ပြန်ပေါ်လာပါမယ်။</p>`;
    $$("[data-v18-unreport]", reportedBox).forEach(b => b.onclick = () => {
      const id = +b.dataset.v18Unreport;
      S.reported = (S.reported || []).filter(x => x !== id);
      save(); renderAll();
      toast("မေးခွန်းကို Solo စာရင်းထဲ ပြန်ထည့်ပြီးပါပြီ");
    });
  }

  /* ============================================================
     5. Achievements / badges — grid in profile, coin bonus once,
     toast on unlock. Checked after finishes, live events, and on
     a cheap poll (covers daily-claim streak changes).
     ============================================================ */
  const BADGES = [
    { id: "first-win", icon: "★", name: "ပထမဆုံး အနိုင်", desc: "ပထမဆုံး အနိုင်ပွဲ ရပါ", reward: 100,
      test: () => !!(S.feat && S.feat.wins >= 1) },
    { id: "wins-10", icon: "♛", name: "အနိုင် ၁၀ ပွဲ", desc: "အနိုင်ပွဲ စုစုပေါင်း ၁၀ ပွဲ ရပါ", reward: 200,
      test: () => !!(S.feat && S.feat.wins >= 10) },
    { id: "streak-7", icon: "◆", name: "၇ ရက် ဆက်တိုက်", desc: "နေ့စဉ်ဆု ၇ ရက် ဆက်တိုက် ယူပါ", reward: 150,
      test: () => !!(S.daily && S.daily.streakDay >= 7) },
    { id: "perfect-solo", icon: "✦", name: "Solo အကုန်မှန်", desc: "Solo တစ်ပွဲ မေးခွန်းအားလုံး မှန်ပါ", reward: 150,
      test: () => !!V.flags.perfectSolo },
    { id: "guess-streak-3", icon: "●", name: "ခန့်မှန်း ၃ ကြိမ်ဆက်", desc: "Live ကြည့်ရှုသူ ခန့်မှန်းချက် ၃ ကြိမ် ဆက်တိုက် မှန်ပါ", reward: 100,
      test: () => V.bestGuessStreak >= 3 },
    { id: "live-first", icon: "▲", name: "ပထမဆုံး Live ပွဲ", desc: "Live ပွဲ တစ်ပွဲ အဆုံးထိ ပါဝင်ပါ", reward: 100,
      test: () => V.flags.liveMatchesTotal >= 1 },
    { id: "live-champion", icon: "♞", name: "Live ချန်ပီယံ", desc: "Live Show မှာ ချန်ပီယံ ဖြစ်ပါ", reward: 300,
      test: () => !!V.flags.liveChampion },
    { id: "correct-100", icon: "♥", name: "အဖြေမှန် ၁၀၀", desc: "အဖြေမှန် စုစုပေါင်း ၁၀၀ ခု ရပါ", reward: 200,
      test: () => (S.correctTotal || 0) >= 100 },
    { id: "duel-first", icon: "⚔", name: "1v1 ပထမအနိုင်", desc: "Live 1v1 တစ်ပွဲ နိုင်ပါ (server မှတ်တမ်း)", reward: 150,
      test: () => !!((S.serverStats || {}).duelWins >= 1) },
    { id: "duel-wins-10", icon: "♜", name: "1v1 အနိုင် ၁၀ ပွဲ", desc: "Live 1v1 အနိုင် စုစုပေါင်း ၁၀ ပွဲ ရပါ", reward: 400,
      test: () => !!((S.serverStats || {}).duelWins >= 10) },
    { id: "private-champion", icon: "⌂", name: "ကိုယ်ပိုင်အခန်း ချန်ပီယံ", desc: "ကိုယ်ပိုင်အခန်းပွဲမှာ ချန်ပီယံ ဖြစ်ပါ", reward: 200,
      test: () => !!((S.serverStats || {}).privateWins >= 1) },
    { id: "season-star", icon: "✧", name: "ရာသီ ကြယ်ပွင့်", desc: "ရာသီ တာဝန် ၃ ခု ပြီးအောင် လုပ်ပါ", reward: 300,
      test: () => !!(V.season && V.season.claims.length >= 3) }
  ];
  const badgesBox = document.createElement("div");
  badgesBox.id = "v18Badges";
  (function mountBadges() {
    const note = $("#s-profile .fx-stats-note");
    const stats = $("#s-profile .stats");
    if (note) note.after(badgesBox);
    else if (stats) stats.after(badgesBox);
    else { const p = $("#s-profile"); if (p) p.appendChild(badgesBox); }
  })();
  function renderBadges() {
    if (!badgesBox.isConnected) return;
    const got = BADGES.filter(b => V.badges[b.id]).length;
    badgesBox.innerHTML = `
      <div class="sec">အောင်မြင်မှု တံဆိပ်များ <span class="v18-dim">(${mm(got)} / ${mm(BADGES.length)} ခု ရပြီး)</span></div>
      <div class="v18-badges">${BADGES.map(b => {
        const rec = V.badges[b.id];
        return `<div class="v18-badge ${rec ? "v18-badge-unlocked" : "v18-badge-locked"}">
          <span class="v18-badge-icon">${b.icon}</span>
          <b class="v18-badge-name">${b.name}</b>
          <span class="v18-badge-desc">${b.desc}</span>
          <span class="v18-badge-meta">${rec ? fmtDate(rec.date) + " က ရခဲ့သည်" : "ဆု ◉ " + mmNum(b.reward)}</span>
        </div>`;
      }).join("")}</div>`;
  }
  let pendingBadgeToast = [], badgeToastTimer = null;
  function checkAchievements() {
    const newly = [];
    BADGES.forEach(b => {
      if (!V.badges[b.id] && b.test()) {
        V.badges[b.id] = { date: yangonToday() };
        S.coins += b.reward;
        newly.push(b);
      }
    });
    if (!newly.length) return newly;
    save(); renderAll();
    pendingBadgeToast = pendingBadgeToast.concat(newly);
    clearTimeout(badgeToastTimer);
    badgeToastTimer = setTimeout(() => {
      const list = pendingBadgeToast; pendingBadgeToast = [];
      if (!list.length) return;
      const coins = list.reduce((a, b) => a + b.reward, 0);
      toast(list.length === 1
        ? "တံဆိပ် ရပါပြီ: " + list[0].name + " · ဆု ◉ " + mmNum(coins)
        : "တံဆိပ် " + mm(list.length) + " ခု ရပါပြီ · ဆု ◉ " + mmNum(coins));
    }, 2700); /* let the result/daily toast show first */
    return newly;
  }

  /* ============================================================
     6. PWA install + offline note — home and settings.
     ============================================================ */
  let deferredInstallPrompt = null;
  const isStandalone = () =>
    (window.matchMedia && matchMedia("(display-mode: standalone)").matches) ||
    navigator.standalone === true;
  const homeInstallBox = document.createElement("div");
  homeInstallBox.id = "v18HomeInstall";
  (function mountHomeInstall() {
    const home = $("#s-home"); if (home) home.appendChild(homeInstallBox);
  })();
  const settingsInstallBox = document.createElement("div");
  settingsInstallBox.id = "v18SettingsInstall";
  (function mountSettingsInstall() {
    const scr = $("#s-settings");
    if (scr) scr.appendChild(settingsInstallBox);
  })();
  function installHtml() {
    const offlineNote = `<div class="banner v18-offline-banner ${navigator.onLine ? "" : "v18-offline-now"}"><div>
      <b>${navigator.onLine ? "offline ကစားနိုင်သည်" : "အခု offline ဖြစ်နေပါတယ်"}</b>
      <span>offline မှာ Solo / နေ့စဉ်ဆု / ဆိုင် ရသည် · Live က internet လိုပါတယ်</span></div></div>`;
    if (isStandalone() || V.installed)
      return offlineNote + `<p class="sub v18-note">app အဖြစ် install လုပ်ပြီးသားပါ။ ပင်မမျက်နှာပြင်ကနေ တိုက်ရိုက် ဖွင့်နိုင်ပါတယ်။</p>`;
    if (deferredInstallPrompt)
      return offlineNote + `<button class="bigbtn gold v18-install-btn" data-v18-install style="margin-top:12px">ဖုန်းထဲ app အဖြစ် install လုပ်မယ်</button>`;
    return offlineNote + `<p class="sub v18-note">install လုပ်ရန် browser menu ထဲက «Install app / ပင်မမျက်နှာပြင်သို့ ထည့်ရန်» ကို ရွေးပါ။ browser က ခွင့်ပြုမှ install ခလုတ် ဒီမှာ ပေါ်လာပါမယ်။</p>`;
  }
  function renderInstall() {
    [settingsInstallBox].forEach(box => {
      if (!box.isConnected) return;
      box.innerHTML = (box === settingsInstallBox ? `<div class="sec">app install နှင့် offline</div>` : "") + installHtml();
      $$("[data-v18-install]", box).forEach(b => b.onclick = async () => {
        if (!deferredInstallPrompt) return;
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        try {
          promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          if (choice && choice.outcome === "accepted") {
            V.installed = true; save();
            toast("install လုပ်နေပါပြီ — ပင်မမျက်နှာပြင်မှာ ကြည့်ပါ");
          } else toast("install မလုပ်ဖြစ်ပါ — နောက်မှ ပြန်လုပ်နိုင်ပါတယ်");
        } catch (e) { toast("install လုပ်လို့ မရသေးပါ"); }
        renderInstall();
      });
    });
  }
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    renderInstall();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    V.installed = true; save(); renderInstall();
    toast("ရွှေဉာဏ်စမ်း install ပြီးပါပြီ");
  });
  window.addEventListener("online", renderInstall);
  window.addEventListener("offline", renderInstall);

  /* ============================================================
     Result hook — outermost finishSolo wrapper (after v14):
     weekly accumulation + mission counters + perfect flag.
     ============================================================ */
  const _finishSoloV18 = finishSolo;
  finishSolo = function () {
    if (!quiz || quiz.finished) return;
    const mode = quiz.mode || "solo";
    const score = quiz.score, correct = quiz.correct, total = quiz.qs.length;
    _finishSoloV18(); /* v14 + base: coins/xp/stats/result screen */
    ensurePeriods();
    const today = yangonToday();
    V.counters.date = today;
    V.counters.games++; V.countersDay.games++;
    V.counters.correct += correct; V.countersDay.correct += correct;
    if (mode === "challenge" || mode === "online-challenge") { V.counters.challengeGames++; V.countersDay.challengeGames++; }
    if (mode === "solo" && total > 0 && correct / total >= 0.7) {
      V.counters.soloWins++; V.countersDay.soloWins++;
    }
    if (mode === "solo" && total > 0 && correct === total) V.flags.perfectSolo = true;
    if (mode === "solo" && V.season) { V.season.soloGames++; V.season.correct += correct; }
    /* v30: weekly standings are server-side (daily tournament scores
       only) — Solo/tour local scores no longer accumulate here.
       V.weekly.tourDates is kept only for the weekly mission counter
       and is updated by the server tournament result handler. */
    save();
    checkAchievements();
    renderAll();
  };

  /* ---------- live poll: guess streak (reveal only), live match
     counting + champion flag (champion phase, like v14), badge check ---------- */
  let lastRevealKey = "", lastChampKey = "";
  setInterval(() => {
    ensurePeriods();
    if (window.SQ_LIVE && SQ_LIVE.view) {
      let v = null;
      try { v = SQ_LIVE.view(); } catch (e) { v = null; }
      if (v) {
        /* spectator guess streak — judged only at reveal, when the
           correct side is public (anti-cheat: nothing read earlier) */
        if (v.phase === "reveal" && v.reveal && !v.reveal.revive &&
            v.myGuess != null && v.reveal.correct != null) {
          const key = (v.matchId || 0) + "-" + (v.round || 0);
          if (key !== lastRevealKey) {
            lastRevealKey = key;
            if (v.myGuess === v.reveal.correct) {
              V.guessStreak++;
              if (V.guessStreak > V.bestGuessStreak) V.bestGuessStreak = V.guessStreak;
            } else V.guessStreak = 0;
            save(); renderBadges();
          }
        }
        if (v.phase === "champion" && v.role === "player" && v.champion) {
          const key = (v.mode || "") + "-" + (v.matchId || 0) + "-" + (v.champion.winnerId || "");
          if (key !== lastChampKey && !V.liveCounted.includes(key)) {
            lastChampKey = key;
            V.liveCounted.push(key);
            if (V.liveCounted.length > 40) V.liveCounted = V.liveCounted.slice(-40);
            V.counters.liveMatches++; V.countersDay.liveMatches++;
            V.flags.liveMatchesTotal++;
            if (v.champion.winnerId && v.champion.winnerId === v.myId)
              V.flags.liveChampion = true;
            save(); renderMissionsV18(); renderBadges();
          }
        }
      }
    }
    checkAchievements();
  }, 900);

  /* ---------- render hook (outermost renderAll wrapper) ---------- */
  function renderV18() {
    ensurePeriods();
    /* mirror equipped frame/bg so new cosmetics survive reload */
    if (V.mirrorFrame !== S.equippedFrame || V.mirrorBg !== S.equippedBg) {
      V.mirrorFrame = S.equippedFrame; V.mirrorBg = S.equippedBg; save();
    }
    renderWeekly();
    renderSeason();
    renderMissionsV18();
    renderEntranceShop();
    renderReported();
    renderBadges();
    renderInstall();
  }
  const _renderAllV18 = renderAll;
  renderAll = function () { _renderAllV18(); renderV18(); };
  if (window.SQ) {
    SQ.renderAll = renderAll;
    SQ.v18 = {
      state: V,
      entrance: () => V.equippedEntrance,
      entranceClass: () => "v18-entrance-fx-" + V.equippedEntrance,
      entrances: ENTRANCES,
      applyEntranceBody,
      checkAchievements,
      render: renderV18,
      weekStart: currentWeekStart,
      weekly: () => V.weekly,
      season: () => V.season, seasonBadge, renderSeason
    };
  }
  applyEntranceBody();
  save();
  renderV18();
  checkAchievements(); /* retroactive badges (wins/streak/correct already earned) */
})();

/* ============================================================
   v35 Professional Phase 1 (Weeks 2–4) — onboarding + play-now,
   tidy Home, offline/error retry, settings animation toggle,
   design-system pass (CSS), daily-challenge clarity strip,
   Live schedule countdown (20:00 Asia/Yangon, informational
   only — queue stays open) + reminder opt-in.
   ============================================================ */
(function () {
  const F = S.feat;
  F.settings = Object.assign({ music: true, sfx: true, vibrate: true }, F.settings || {});
  const mqReduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)");
  if (typeof F.settings.reduceMotion !== "boolean")
    /* v36 low-end default: OS reduce-motion or <=2GB device memory */
    F.settings.reduceMotion = !!(mqReduce && mqReduce.matches) ||
      !!(navigator.deviceMemory && navigator.deviceMemory <= 2);
  if (typeof F.onboarded !== "boolean") F.onboarded = (S.games || 0) > 0;
  if (typeof F.liveReminder !== "boolean") F.liveReminder = false;
  save();

  /* ---------- reduce animation (in-app + OS preference) ---------- */
  function applyReduceMotion() {
    const on = !!F.settings.reduceMotion || !!(mqReduce && mqReduce.matches);
    document.body.classList.toggle("sq-reduce-motion", on);
    const st = $("#fxSetAnimState");
    if (st) st.textContent = F.settings.reduceMotion ? "လျှော့ထားသည်" : "ပုံမှန်";
    const row = $("#fxSetAnim");
    if (row) row.classList.toggle("fx-on", !!F.settings.reduceMotion);
  }
  if (mqReduce && mqReduce.addEventListener)
    mqReduce.addEventListener("change", applyReduceMotion);

  /* ---------- play now (first game without reading) ---------- */
  function playNow() {
    soloCat = "all";
    if ((S.games || 0) === 0) { soloDiff = "easy"; soloCount = 5; }
    else { soloDiff = "medium"; soloCount = 10; }
    $$("#soloDiff button").forEach(x => x.classList.toggle("sel", x.dataset.diff === soloDiff));
    $$("#soloCount button").forEach(x => x.classList.toggle("sel", +x.dataset.count === soloCount));
    catButtons($("#soloCats"), true);
    startSolo();
  }
  const playNowBtn = $("#playNowBtn");
  if (playNowBtn) playNowBtn.onclick = playNow;
  const playNowSub = $("#playNowSub");
  if (playNowSub && (S.games || 0) === 0)
    playNowSub.textContent = "ပထမပွဲ · မေးခွန်းလွယ် ၅ ခု · ချက်ချင်း စမယ်";

  /* ---------- onboarding (short, skippable, replayable) ---------- */
  const ob = document.createElement("div");
  ob.id = "sqOnboard"; ob.hidden = true;
  ob.setAttribute("role", "dialog"); ob.setAttribute("aria-label", "ကစားနည်း လမ်းညွှန်");
  ob.innerHTML = `
    <div class="ob-card">
      <button class="ob-skip" id="obSkip" type="button">ကျော်မယ် ✕</button>
      <div class="ob-logo">ရွှေဉာဏ်စမ်း</div>
      <h2 class="ob-title">ကြိုဆိုပါတယ်</h2>
      <div class="ob-steps">
        <div class="ob-step"><b>၁</b><span>မေးခွန်းကို ဖတ်ပါ</span></div>
        <div class="ob-step"><b>၂</b><span>အဖြေ ၄ ခုထဲက မှန်တာကို နှိပ်ပါ<br>မြန်မြန်မှန်ရင် အမှတ်ပိုရမယ်</span></div>
        <div class="ob-step"><b>၃</b><span>✓ အဖြေမှန် · ✗ အဖြေမှား<br>ဆု coin နဲ့ အဆင့် တက်လာမယ်</span></div>
      </div>
      <button class="playnow ob-play" id="obPlay" type="button"><span class="playnow-t">▶ ချက်ချင်းကစား</span><span class="playnow-s">ပထမပွဲ · မေးခွန်းလွယ် ၅ ခု</span></button>
      <button class="guestbtn" id="obHome" type="button">ပင်မမျက်နှာပြင် ကြည့်မယ်</button>
      <p class="sub ob-note">Live Show က နေ့တိုင်း ည ၈ နာရီ အထူးပွဲရှိပြီး အချိန်မရွေးလည်း တန်းစီနိုင်ပါတယ်။</p>
    </div>`;
  $(".phone").appendChild(ob);
  let obShown = false;
  function closeOnboard() {
    F.onboarded = true; save();
    ob.hidden = true;
  }
  function showOnboard() { ob.hidden = false; obShown = true; }
  $("#obSkip").onclick = closeOnboard;
  $("#obHome").onclick = () => { closeOnboard(); go("home"); };
  $("#obPlay").onclick = () => { closeOnboard(); playNow(); };
  /* first Home entry for a brand-new player only */
  const _go35 = go;
  go = function (name) {
    _go35(name);
    if (name === "home" && !F.onboarded && !obShown && (S.games || 0) === 0)
      showOnboard();
  };
  if (window.SQ) SQ.go = go;

  /* ---------- Live schedule countdown (20:00 Asia/Yangon) ----------
     Informational only: the queue is never locked by this. */
  function yangonParts(now) {
    const y = new Date((now || Date.now()) + 6.5 * 3600 * 1000);
    return { h: y.getUTCHours(), m: y.getUTCMinutes(), s: y.getUTCSeconds() };
  }
  function msToShow(now) {
    const p = yangonParts(now);
    const into = ((p.h * 60 + p.m) * 60 + p.s) * 1000;
    const target = 20 * 3600 * 1000;
    return into < target ? target - into : target + 24 * 3600 * 1000 - into;
  }
  function schedText() {
    const left = msToShow();
    const h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000),
          s = Math.floor(left % 60000 / 1000);
    const p = yangonParts();
    const liveWindow = p.h === 20;
    return liveWindow
      ? "နေ့တိုင်း ည ၈:၀၀ Live Show အထူးပွဲ · အခု အထူးပွဲချိန် ဖြစ်ပါတယ် — တန်းစီဝင်ပါ"
      : "နေ့တိုင်း ည ၈:၀၀ Live Show အထူးပွဲ · စရန် " + mm(h) + " နာရီ " +
        mm(m) + " မိနစ် " + mm(s) + " စက္ကန့် ကျန်";
  }
  function renderSched() {
    $$("[data-sched]").forEach(el => { el.textContent = schedText(); });
    const sub = $("#playNowSub");
    if (sub) sub.textContent = (S.games || 0) === 0
      ? "ပထမပွဲ · မေးခွန်းလွယ် ၅ ခု · ချက်ချင်း စမယ်"
      : "မေးခွန်း ၁၀ ခု · ချက်ချင်း စမယ်";
  }
  renderSched();
  setInterval(renderSched, 1000);

  /* ---------- reminder opt-in (notification permission flow) ----------
     Fires 19:45 Yangon while the app/PWA is open. There is no
     server-side scheduled push yet, so a fully closed app cannot
     be woken by this reminder — stated plainly in the UI note. */
  function renderReminder() {
    const btn = $("#liveRemindBtn");
    if (btn) btn.textContent = F.liveReminder
      ? "သတိပေးချက် ဖွင့်ထားပြီ ✓ (ည ၇:၄၅ သတိပေးမယ်) — ပိတ်ရန် နှိပ်ပါ"
      : "ည ၈ နာရီ ပွဲအတွက် သတိပေးချက် ဖွင့်မယ်";
    const st = $("#fxSetRemindState");
    if (st) st.textContent = F.liveReminder ? "ဖွင့်ထား" : "ပိတ်ထား";
    const row = $("#fxSetRemind");
    if (row) row.classList.toggle("fx-on", !!F.liveReminder);
  }
  async function toggleReminder() {
    if (F.liveReminder) {
      F.liveReminder = false; save(); renderReminder();
      toast("Live Show သတိပေးချက် ပိတ်ထားပါပြီ");
      return;
    }
    if (!("Notification" in window)) {
      toast("ဒီ browser/app မှာ အကြောင်းကြားစာ မရပါ — countdown ကို ကြည့်ပြီး ဝင်ပါ");
      return;
    }
    let perm = Notification.permission;
    if (perm === "default") {
      try { perm = await Notification.requestPermission(); } catch (e) { perm = "denied"; }
    }
    if (perm !== "granted") {
      toast("အကြောင်းကြားစာ ခွင့်ပြုချက် မရပါ — browser settings မှာ ဖွင့်ပါ");
      return;
    }
    F.liveReminder = true; save(); renderReminder();
    toast("သတိပေးချက် ဖွင့်ထားပါပြီ — ည ၇:၄၅ မှာ သတိပေးပါမယ် (app ဖွင့်ထားစဉ်)");
  }
  const remindBtn = $("#liveRemindBtn");
  if (remindBtn) remindBtn.onclick = toggleReminder;
  function checkReminder() {
    if (!F.liveReminder || !("Notification" in window) ||
        Notification.permission !== "granted") return;
    const p = yangonParts();
    const today = yangonToday();
    if (p.h === 19 && p.m >= 45 && F.liveReminderLast !== today) {
      F.liveReminderLast = today; save();
      const title = "ရွှေဉာဏ်စမ်း Live Show";
      const opts = { body: "ည ၈ နာရီ အထူးပွဲ မကြာမီ စပါမယ် — တန်းစီဝင်ထားပါ",
                     icon: "assets/img/icon-192.png", tag: "sq-live-reminder" };
      if (navigator.serviceWorker && navigator.serviceWorker.ready)
        navigator.serviceWorker.ready
          .then(reg => reg.showNotification(title, opts))
          .catch(() => { try { new Notification(title, opts); } catch (e) {} });
      else { try { new Notification(title, opts); } catch (e) {} }
      toast("Live Show အထူးပွဲ ည ၈ နာရီ စပါမယ် — တန်းစီဝင်ထားပါ");
    }
  }
  setInterval(checkReminder, 30000);
  checkReminder();

  /* ---------- settings additions: animation / reminder / replay ---------- */
  const settingsScr = $("#s-settings");
  if (settingsScr) {
    const box = document.createElement("div");
    box.id = "v35Settings";
    box.innerHTML = `
      <div class="sec">ရွေ့လျားမှု</div>
      <button class="row fx-toggle" id="fxSetAnim"><span style="flex:1"><b>animation လျှော့မယ်</b><span>character လှုပ်ရှားမှုနှင့် effect များ လျှော့ပြီး ဖုန်းအနိမ့်မှာ ချောမွေ့စေမယ်</span></span><span class="sc" id="fxSetAnimState"></span></button>
      <div class="sec">Live Show</div>
      <button class="row fx-toggle" id="fxSetRemind"><span style="flex:1"><b>ည ၈ နာရီ ပွဲ သတိပေးချက်</b><span>ည ၇:၄၅ မှာ သတိပေးမယ် · app ဖွင့်ထားစဉ်သာ (server push မဟုတ်သေးပါ)</span></span><span class="sc" id="fxSetRemindState"></span></button>
      <button class="row" id="fxReplayOnboard"><span style="flex:1"><b>ကစားနည်း လမ်းညွှန် ပြန်ကြည့်မယ်</b><span>ကစားသူသစ် လမ်းညွှန်ကို ပြန်ဖွင့်မယ်</span></span><span class="sc">›</span></button>`;
    const note = settingsScr.querySelector(".fair");
    if (note) note.before(box); else settingsScr.appendChild(box);
    $("#fxSetAnim").onclick = () => {
      F.settings.reduceMotion = !F.settings.reduceMotion;
      save(); applyReduceMotion();
      toast(F.settings.reduceMotion
        ? "animation လျှော့ထားပါပြီ"
        : "animation ပုံမှန် ပြန်ဖွင့်ထားပါပြီ");
      renderAll();
    };
    $("#fxSetRemind").onclick = toggleReminder;
    $("#fxReplayOnboard").onclick = showOnboard;
  }
  applyReduceMotion();
  renderReminder();

  /* ---------- daily challenge clarity strip ---------- */
  const tourDaily = $("#fxTourDaily");
  if (tourDaily && !$("#v35DailyStrip")) {
    const strip = document.createElement("div");
    strip.id = "v35DailyStrip"; strip.className = "daily-strip";
    strip.innerHTML = "<b>ဒီနေ့ စိန်ခေါ်ပွဲ</b> · လူတိုင်း မေးခွန်းအတူတူ ၁၀ ခု · တစ်ရက် တစ်ကြိမ်သာ · အမှတ်ကို server က တွက်ပေးမယ်";
    tourDaily.prepend(strip);
  }

  /* ---------- global offline bar + retry (no dead-end) ---------- */
  const bar = document.createElement("div");
  bar.id = "sqOfflineBar"; bar.hidden = true;
  bar.innerHTML = `<span>အင်တာနက် ပြတ်နေပါတယ် — Solo / နေ့စဉ်ဆု offline ကစားနိုင်ပါတယ်</span>
    <button type="button" id="sqOfflineRetry">ထပ်ကြိုးစားမယ်</button>`;
  $(".phone").appendChild(bar);
  function renderOffline() { bar.hidden = navigator.onLine; }
  window.addEventListener("offline", () => {
    renderOffline();
    toast("အင်တာနက် ပြတ်သွားပါပြီ — Solo offline ဆက်ကစားနိုင်ပါတယ်");
  });
  window.addEventListener("online", () => {
    renderOffline();
    toast("အင်တာနက် ပြန်ရပါပြီ");
    if (window.__sqFetchTour) window.__sqFetchTour();
    renderAll();
  });
  $("#sqOfflineRetry").onclick = () => {
    renderOffline();
    if (!navigator.onLine) { toast("အင်တာနက် မရသေးပါ — Solo offline ကစားနိုင်ပါတယ်"); return; }
    if (window.__sqFetchTour) window.__sqFetchTour();
    renderAll();
    toast("ပြန်ချိတ်ဆက်နေပါတယ်…");
  };
  renderOffline();
  /* board / weekly / season error retry buttons */
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-sq-retry-tour]");
    if (!b) return;
    if (!navigator.onLine) { toast("အင်တာနက် မရသေးပါ — Solo offline ကစားနိုင်ပါတယ်"); return; }
    b.disabled = true; b.textContent = "ဖွင့်နေပါတယ်…";
    if (window.__sqFetchTour) window.__sqFetchTour();
    setTimeout(() => renderAll(), 600);
  });

  if (window.SQ) SQ.v35 = { playNow, showOnboard, schedText, msToShow,
    toggleReminder, applyReduceMotion };
})();
