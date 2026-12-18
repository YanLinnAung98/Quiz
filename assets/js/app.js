"use strict";
/* ရွှေဉာဏ်စမ်း Phase ၁ — Solo + profile + ဆိုင် + နေ့စဉ်ဆု (offline, localStorage) */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const MM = "၀၁၂၃၄၅၆၇၈၉";
const mm = n => String(n).replace(/\d/g, d => MM[d]);
const mmNum = n => mm(Number(n).toLocaleString("en-US"));
const KEYS = ["က", "ခ", "ဂ", "ဃ"];

const CHARACTERS = [
  { id: "taikpon", name: "မောင်တိုက်ပုံ", img: window.SQ_IMG["char-taikpon"] },
  { id: "acheik", name: "မအချိတ်", img: window.SQ_IMG["char-acheik"] },
  { id: "modern", name: "ကိုခေတ်မီ", img: window.SQ_IMG["char-modern"] },
  { id: "shan", name: "ရှမ်းမလေး", img: window.SQ_IMG["char-shan"] },
  { id: "golden", name: "မရွှေဝါ", img: window.SQ_IMG["char-golden"] },
  { id: "glasses", name: "ဦးမျက်မှန်", img: window.SQ_IMG["char-glasses"] }
];
const COSMETICS = [
  { id: "frame-gold", name: "ရွှေရောင် profile frame", desc: "profile နဲ့ စင်မြင့်မှာ ရွှေဘောင် တောက်ပမည်", price: 400, kind: "frame-gold" },
  { id: "frame-jade", name: "ကျောက်စိမ်း profile frame", desc: "ကျောက်စိမ်းရောင် ဘောင် အလင်းဖြင့်", price: 400, kind: "frame-jade" },
  { id: "sparkle", name: "ကြယ်မှုန် စင်တက် effect", desc: "character ပတ်လည်မှာ ကြယ်မှုန်များ လင်းမည်", price: 600, kind: "sparkle" },
  { id: "podium-gold", name: "Podium ရွှေဘောင် အလှဆင်", desc: "Live စင်မြင့် podium ကို ရွှေဘောင်ဖြင့် အလှဆင်မည်", price: 500, kind: "frame-gold" },
  { id: "outfit-thingyan", name: "သင်္ကြန် ဝတ်စုံ အထူး", desc: "ရာသီအလိုက် ဝတ်စုံ — မကြာမီ ပုံအသစ် လာမည်", price: 800, kind: "sparkle" },
  { id: "victory-dance", name: "အောင်ပွဲခံ အက animation", desc: "နိုင်တဲ့အခါ အထူးအောင်ပွဲခံ လှုပ်ရှားမှု — မကြာမီ", price: 700, kind: "sparkle" }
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
const COIN_PACKS = [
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
function save() { try { localStorage.setItem("shwequiz-v1", JSON.stringify(S)); } catch (e) {} }
const level = () => Math.floor(S.xp / 500) + 1;
const tier = () => level() >= 10 ? "ရွှေတန်း" : level() >= 5 ? "ငွေတန်း" : "ကြေးတန်း";
const myChar = () => CHARACTERS.find(c => c.id === S.character) || CHARACTERS[0];

let toastTimer = null;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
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
  $$(".screen").forEach(s => s.classList.toggle("on", s.id === "s-" + name));
  $("#mainNav").style.display = ["login", "lobby", "live"].includes(name) ? "none" : "flex";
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
  const s = document.createElement("script"); s.src = "assets/js/intro.js?v=13";
  s.onload = set; document.head.appendChild(s);
}
function applyMotion() {
  if (!window.SQMotion) return;
  if (current === "login") mountMotion($("#loginHost"), "host", "wave");
  if (current === "home" || current === "livehome") loadIntroArt();
  if (current === "home") mountMotion($("#homeAvatar"), S.character, "idle");
  if (current === "profile") {
    mountMotion($("#profileAvatar"), S.character, "idle");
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
  el.innerHTML = window.SQ_CATEGORIES.filter(c => withAll || c.id !== "all")
    .map(c => `<button class="cat ${c.id === soloCat ? "sel" : ""}" data-cat="${c.id}">${c.label}</button>`).join("");
  $$("[data-cat]", el).forEach(b => b.onclick = () => { soloCat = b.dataset.cat; catButtons($("#soloCats"), true); catButtons($("#homeCats"), false); if (el.id === "homeCats") go("solo"); });
}
catButtons($("#soloCats"), true); catButtons($("#homeCats"), false);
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
    quiz.timeLeft -= 0.1;
    if (quiz.timeLeft <= 0) { quiz.timeLeft = 0; drawTimer(); answer(-1); return; }
    drawTimer();
  }, 100);
}
function drawTimer() {
  const pct = quiz.timeTotal ? quiz.timeLeft / quiz.timeTotal * 100 : 0;
  const t = $("#quizTimer");
  t.style.background = `conic-gradient(${quiz.timeLeft <= 5 ? "#e23a5a" : "#f6c453"} ${pct}%,rgba(255,255,255,.12) 0)`;
  $("#quizTimerNum").textContent = mm(Math.ceil(quiz.timeLeft));
}
function updateLifelines() {
  const f = $("#life5050"), t = $("#lifeTime");
  f.textContent = "၅၀ : ၅၀ (×" + mm(S.lifelines.fifty) + ")";
  t.textContent = "အချိန်တိုး +၅ စက္ကန့် (×" + mm(S.lifelines.time) + ")";
  f.disabled = quiz.locked || quiz.used5050 || S.lifelines.fifty <= 0;
  t.disabled = quiz.locked || quiz.usedTime || S.lifelines.time <= 0;
}
function answer(i) {
  if (!quiz || quiz.locked) return;
  quiz.locked = true; stopTimer();
  const q = quiz.qs[quiz.idx];
  const btns = $$("#quizAns button");
  btns.forEach((b, bi) => {
    b.disabled = true;
    if (bi === q.answerIdx) b.classList.add("right");
    else if (bi === i) b.classList.add("wrong");
  });
  const fb = $("#fb");
  if (i === q.answerIdx) {
    const gained = 100 + Math.round(quiz.timeLeft) * 10;
    quiz.score += gained; quiz.correct++;
    fb.textContent = "မှန်ပါတယ်။ +" + mmNum(gained) + " မှတ်"; fb.className = "";
    beep(880, 0.18);
  } else {
    fb.textContent = i < 0 ? "အချိန်ကုန်သွားပါပြီ။ အဖြေမှန်ကို အစိမ်းရောင် ပြထားပါတယ်။" : "မှားပါတယ်။ အဖြေမှန်ကို အစိမ်းရောင် ပြထားပါတယ်။";
    fb.className = "bad"; beep(220, 0.25);
  }
  $("#quizScore").textContent = mmNum(quiz.score) + " မှတ်";
  $("#quizExplainText").textContent = q.explanation;
  $("#quizExplain").style.display = "block";
  $("#nextQBtn").textContent = quiz.idx + 1 >= quiz.qs.length ? "ရလဒ် ကြည့်မယ် ›" : "နောက်မေးခွန်း ›";
  $("#nextQBtn").style.display = "block";
  updateLifelines();
}
$("#nextQBtn").onclick = () => {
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
  quiz.timeLeft += 5; quiz.timeTotal += 5; drawTimer(); updateLifelines();
  toast("အချိန် ၅ စက္ကန့် တိုးပေးလိုက်ပါပြီ");
};
$("#reportBtn").onclick = () => {
  const q = quiz.qs[quiz.idx];
  if (!S.reported.includes(q.id)) { S.reported.push(q.id); save(); }
  $("#reportBtn").textContent = "report ပို့ပြီးပါပြီ";
  toast("မေးခွန်းကို စစ်ဆေးရန် မှတ်သားထားပါပြီ");
};
$("#quitQuizBtn").onclick = () => { stopTimer(); quiz = null; go("solo"); };
$("#startSoloBtn").onclick = startSolo;
$("#playAgainBtn").onclick = startSolo;
function finishSolo() {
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
  $("#coinPacks").innerHTML = COIN_PACKS.map((p, i) =>
    `<div class="shopitem ${p.hot ? "hot" : ""}"><div class="amt">◉ ${mmNum(p.amt)}</div><div class="lbl">${p.label}</div><button data-pack="${i}">${p.price}</button></div>`).join("");
  $$("#coinPacks [data-pack]").forEach(b => b.onclick = () => toast("ငွေပေးချေမှုစနစ် မကြာမီ လာပါမယ်"));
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
      : `<button class="buybtn" data-cos="${c.id}">◉ ${mmNum(c.price)}</button>`;
    return `<div class="row"><span><b>${c.name}</b><span>${c.desc}</span></span>${btn}</div>`;
  }).join("");
  $$("#cosmeticShop [data-cos]").forEach(b => b.onclick = () => {
    const c = COSMETICS.find(x => x.id === b.dataset.cos);
    tryCosmetic = c; drawTry();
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

/* ---------- အဆင့်ဇယား (နမူနာ) ---------- */
const BOARD_SAMPLE = {
  week: [["နမူနာ ကစားသူ က", 9150], ["နမူနာ ကစားသူ ခ", 8420], ["နမူနာ ကစားသူ ဂ", 7980], ["နမူနာ ကစားသူ ဃ", 7540]],
  month: [["နမူနာ ကစားသူ ခ", 28400], ["နမူနာ ကစားသူ က", 26150], ["နမူနာ ကစားသူ ဃ", 23980], ["နမူနာ ကစားသူ ဂ", 22040]],
  friends: [["နမူနာ သူငယ်ချင်း က", 4200], ["နမူနာ သူငယ်ချင်း ခ", 3850]]
};
let boardTab = "week";
$$("#boardTabs button").forEach(b => b.onclick = () => {
  boardTab = b.dataset.board;
  $$("#boardTabs button").forEach(x => x.classList.toggle("sel", x === b));
  renderBoard();
});
function renderBoard() {
  const rows = BOARD_SAMPLE[boardTab].map(([name, score], i) =>
    `<div class="row"><b style="color:${i === 0 ? "#ffd982" : "#c9c3f2"}">${mm(i + 1)}</b><span><b>${name}</b><span>နမူနာစာရင်း</span></span><span class="sc">${mmNum(score)}</span></div>`);
  rows.push(`<div class="row me"><b style="color:#ffd982">—</b><span><b>${S.name} (ကျွန်တော်)</b><span>အကောင်းဆုံး မှတ် · အဆင့် ${mm(level())}</span></span><span class="sc">${mmNum(S.bestScore)}</span></div>`);
  $("#boardList").innerHTML = rows.join("");
}

/* ---------- ဝင်/ထွက် / profile ---------- */
$("#guestBtn").onclick = () => { save(); go("home"); toast("ဧည့်သည်အဖြစ် ဝင်လာပါပြီ"); };
$("#loginBtn").onclick = () => {
  const name = $("#loginName").value.trim();
  if (!name) { toast("အမည် ရိုက်ထည့်ပါ"); return; }
  S.name = name; S.guest = false; save(); go("home");
  toast("အမည်သိမ်းပြီး ဝင်လာပါပြီ — online အကောင့်စနစ် မကြာမီ လာမည်");
};
$("#logoutBtn").onclick = () => { save(); go("login"); };
$("#saveNameBtn").onclick = () => {
  const name = $("#nameInput").value.trim();
  if (!name) { toast("အမည်အသစ် ရိုက်ထည့်ပါ"); return; }
  S.name = name; save(); renderAll(); toast("အမည် ပြောင်းပြီးပါပြီ");
};
$("#soundRow").onclick = () => {
  S.sound = !S.sound; save(); renderAll();
  if (window.SQBgm) SQBgm.setMuted(!S.sound);
  if (S.sound) beep(880, 0.15);
};
$("#notifRow").onclick = () => { S.notif = !S.notif; save(); renderAll(); toast(S.notif ? "အကြောင်းကြားစာ ဖွင့်ထားပါပြီ" : "အကြောင်းကြားစာ ပိတ်ထားပါပြီ"); };
$("#friendSearchBtn").onclick = () => toast("သူငယ်ချင်း ရှာဖွေမှုစနစ် မကြာမီ လာပါမယ်");

/* ---------- စတင် ---------- */
save(); renderAll();
const startScreen = (location.hash || "").replace("#", "");
window.SQ_START_SCREEN = startScreen;
go(["home", "solo", "livehome", "lobby", "live", "friends", "tour", "shop", "daily", "board", "profile", "login"].includes(startScreen) ? startScreen : "login");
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
