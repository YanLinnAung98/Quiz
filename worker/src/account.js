// ရွှေဉာဏ်စမ်း account + server coin ledger (Step 1)
// Account တစ်ခုချင်းစီကို သီးခြား Durable Object (AccountStore) ထဲ သိမ်းသည် —
// DO name = "acct:" + nameKey မို့ အမည်ထပ်မှုကို DO တစ်ခုတည်းက ဆုံးဖြတ်သည်။
// PIN / recovery code / session token အားလုံး hash သာ သိမ်းသည် (raw မသိမ်း)။
// Storage adapter: { get(key), put(key, value), delete(key) } (async)
// Step 2 (v20): online friends + async challenge. Directory/challenge data
// lives in ONE extra AccountStore DO instance ("directory:main") — same
// class/binding, no new deploy binding. Internal actions (int- / dir- ) are
// reachable only DO-to-DO; worker/src/index.js allowlists public actions.
// Step 4 (v25): manual payment orders + admin panel. Orders/audit/reports
// live in the same directory DO. Coin packs below are the server-authoritative
// catalog (client pay-config.js only mirrors them for display). Admin key:
// initial key comes from env ADMIN_KEY_HASH (SHA-256 hex, set by Yan/parent
// at deploy — never a raw key in code/repo); admin can rotate it in-panel,
// after which the PBKDF2 hash stored in the directory DO wins. If neither is
// set, admin login is disabled (admin_not_configured) — safe default.
// v28: user profile photo — 256x256 JPEG (<=32KB server cap) stored base64
// in the account DO record (NOT in synced profile), served via
// GET /avatar/<name>?v=<version> with immutable cache. Directory index and
// public payloads carry only avatarVersion. Reports aggregate in directory.
import { QUESTIONS } from "./questions.js";

/* Coin ထုပ် catalog — server အမှန် (ဈေးနှုန်း ကျပ်၊ coin ပမာဏ)။
   Client assets/js/pay-config.js မှာ ပြသရန်သာ mirror လုပ်ထားသည် —
   ပြောင်းရင် နှစ်နေရာလုံး ပြောင်းပါ။ Coin ကို ငွေအဖြစ် ပြန်ထုတ်/လွှဲ မရပါ။ */
export const PAY_PACKS = [
  { id: "pack-500", coins: 500, priceKyat: 1000, label: "အစမ်းထုပ်" },
  { id: "pack-3000", coins: 3000, priceKyat: 5000, label: "အရောင်းရဆုံး" },
  { id: "pack-8000", coins: 8000, priceKyat: 10000, label: "အပို ၂၀% ပါ" },
  { id: "pack-20000", coins: 20000, priceKyat: 20000, label: "အပို ၅၀% ပါ" }
];
export const PAY_METHODS = ["kbzpay", "wavepay"];

export const ACCT_CFG = {
  pinMin: 4, pinMax: 6,
  nameMin: 2, nameMax: 24,
  sessionTtlMs: 90 * 24 * 3600 * 1000,
  maxSessions: 5,
  loginFailLimit: 5, loginLockMs: 15 * 60 * 1000,
  syncMinIntervalMs: 1500,
  // coin ledger ကန့်သတ်ချက် — sync တစ်ကြိမ်နဲ့ တစ်နာရီအတွင်း စုစုပေါင်း
  coinGainPerSync: 5500,        // v36: live ဆု ◉၅,၀၀၀ + badge/mission အပို (server က live ဆုကို တိုက်ရိုက် credit သည်)
  coinLossPerSync: 5000,
  coinGainPerHour: 12000,
  coinLossPerHour: 20000,
  migrationCoinCap: 6000,       // v36: guest -> account တင်သွင်းမှု cap (လိမ်လည် mint လျှော့ရန်)
  migrationXpCap: 6000,
  coinsHardCap: 1000000,
  avatarMaxBytes: 32768,        // client targets <=30KB; server hard cap
  avatarSize: 256,
  avatarUploadsPerHour: 5,
  avatarMinIntervalMs: 10000
};

const CHARACTERS = ["taikpon", "acheik", "modern", "shan", "golden", "glasses"];
const COSMETICS = ["frame-gold", "frame-jade", "sparkle", "podium-gold", "outfit-thingyan", "victory-dance"];
const POSES = ["wave", "celebrate", "think"];
const FRAMES = ["gold", "teal", "pink", "violet", "rainbow", "ruby", "sapphire", "goldroyal"];
const BGS = ["indigo", "sunset", "jade", "royal", "festival", "nightmarket", "dawn"];
const ENTRANCES = ["none", "spotlight", "confetti", "lantern", "goldrain"];
const BADGES = ["first-win", "wins-10", "streak-7", "perfect-solo", "guess-streak-3", "live-first", "live-champion", "correct-100", "duel-first", "duel-wins-10", "private-champion", "season-star"];

/* ---------- helpers ---------- */
const MM_DIGITS = "၀၁၂၃၄၅၆၇၈၉";
export function normalizePin(pin) {
  return String(pin == null ? "" : pin).replace(/[၀-၉]/g, d => String(MM_DIGITS.indexOf(d))).trim();
}
export function normalizeName(name) {
  return String(name == null ? "" : name).replace(/\s+/g, " ").trim().slice(0, ACCT_CFG.nameMax);
}
export function nameKey(name) {
  return normalizeName(name).toLowerCase();
}
export function validName(name) {
  const n = normalizeName(name);
  return n.length >= ACCT_CFG.nameMin && !/[\u0000-\u001f\u007f<>"'`\\]/.test(n);
}
export function validPin(pin) {
  const p = normalizePin(pin);
  return /^[0-9]+$/.test(p) && p.length >= ACCT_CFG.pinMin && p.length <= ACCT_CFG.pinMax;
}
function hex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
function unhex(s) {
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
}
function randomBytes(n, rng) {
  if (rng) { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = Math.floor(rng() * 256); return b; }
  return crypto.getRandomValues(new Uint8Array(n));
}
async function pbkdf2(secret, saltHex, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations }, key, 256);
  return hex(new Uint8Array(bits));
}
async function sha256(s) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return hex(new Uint8Array(h));
}
function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function genRecoveryCode(rng) {
  const bytes = randomBytes(12, rng);
  const chars = Array.from(bytes, b => CODE_CHARS[b % CODE_CHARS.length]).join("");
  return chars.slice(0, 4) + "-" + chars.slice(4, 8) + "-" + chars.slice(8, 12);
}
export function normalizeRecovery(code) {
  return String(code == null ? "" : code).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/* ---------- profile sanitize / clamp ---------- */
const num = (v, cap) => {
  v = Number(v);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(cap, Math.floor(v)));
};
const str = (v, max) => typeof v === "string" ? v.slice(0, max) : "";
const pickList = (v, allowed, max) =>
  Array.isArray(v) ? [...new Set(v.filter(x => allowed.includes(x)))].slice(0, max) : [];
const pickOne = (v, allowed, dflt) => allowed.includes(v) ? v : dflt;
const dateStr = v => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) ? v : null;

/* v28 avatar: strict base64 JPEG, exact 256x256 (SOF marker parse).
   Canvas re-encode on the client strips EXIF; server never trusts type. */
export function decodeAvatarJpeg(b64) {
  if (typeof b64 !== "string" || !b64 || b64.length > 48000) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) return null;
  let bin;
  try { bin = atob(b64); } catch (e) { return null; }
  if (!bin || bin.length > ACCT_CFG.avatarMaxBytes || bin.length < 200) return null;
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  if (b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return null;
  let i = 2, width = 0, height = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    let marker = b[i + 1];
    while (marker === 0xff && i + 2 < b.length) { i++; marker = b[i + 1]; }
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker >= 0xd0 && marker <= 0xd7) { i += 2; continue; }
    const len = (b[i + 2] << 8) + b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return null;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (len < 7) return null;
      height = (b[i + 5] << 8) + b[i + 6];
      width = (b[i + 7] << 8) + b[i + 8];
      break;
    }
    i += 2 + len;
  }
  if (width !== ACCT_CFG.avatarSize || height !== ACCT_CFG.avatarSize) return null;
  return { bytes: b.length, width, height };
}
export function avatarUrl(name, version) {
  return version ? "/avatar/" + encodeURIComponent(name) + "?v=" + version : null;
}

/* ---------- v30 real server tournament ----------
   Daily: same 10 questions for everyone (Asia/Yangon date, chosen
   server-side from the 1,000-question bank), one attempt per account
   per day, per-question server clock, correct answer + explanation
   revealed only after answering/timing out that question. Attempts
   and boards live in the directory DO (same class/binding, no new
   deploy binding). Prize = correct x 20 coins, credited once on
   completion (idempotent ref). There is NO instant rank bonus: rank
   is not final until the day ends, so paying it early would be wrong. */
export const TOUR_CFG = {
  questions: 10,
  prizePerCorrect: 20,
  /* same per-question limits as the solo quiz screen */
  timeLimitSec: { easy: 20, medium: 15, hard: 10 },
  /* network grace after the limit: a correct answer arriving inside
     grace still counts (speed bonus 0); later than that = timeout */
  graceMs: 1500,
  boardTop: 50,
  keepDays: 70 /* v30 season board needs a full calendar month */
};
export function yangonDateStr(nowMs) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Yangon",
    year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));
}
export function tourAddDays(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function tourWeekStart(iso) {
  const d = new Date(iso + "T00:00:00Z");
  return tourAddDays(iso, -((d.getUTCDay() + 6) % 7)); /* Mon=0 .. Sun=6 */
}
function tourSeedRng(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function () {
    h |= 0; h = h + 0x6D2B79F5 | 0;
    let t = Math.imul(h ^ h >>> 15, 1 | h);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function tourShuffle(a, rnd) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/* deterministic per Yangon date — every player gets the same 10, in
   the same order; the ids are also stored on the day record */
export function tourQuestionIds(date) {
  const rnd = tourSeedRng("shwequiz-tour-" + date);
  return tourShuffle(QUESTIONS.map(q => q.id), rnd).slice(0, TOUR_CFG.questions);
}
/* choice order shuffled per user (deterministic per date+user+question) */
export function tourChoiceOrder(date, key, q) {
  const rnd = tourSeedRng("shwequiz-tour-choice-" + date + "|" + key + "|" + q.id);
  return tourShuffle([q.correct, ...(q.wrong || [])], rnd);
}
export function tourTimeLimitSec(q) {
  return TOUR_CFG.timeLimitSec[q && q.difficulty] || 15;
}

export function defaultProfile(name) {
  return {
    name: normalizeName(name), character: "taikpon",
    avatarVersion: 0, avatarUpdatedAt: 0,
    coins: 500, xp: 0, games: 0, correctTotal: 0, answeredTotal: 0, bestScore: 0,
    lifelines: { fifty: 1, time: 1 },
    ownedCosmetics: [], equippedCosmetic: null,
    ownedPoses: ["wave"], equippedPose: "wave",
    ownedFrames: ["gold"], equippedFrame: "gold",
    ownedBgs: ["indigo"], equippedBg: "indigo",
    daily: { lastClaim: null, streakDay: 0 },
    /* v30 server-recorded duel/private stats — written ONLY by
       int-match-result (room DO), never by profile sync */
    serverStats: { duelMatches: 0, duelWins: 0, duelLosses: 0, duelDraws: 0,
                   privateMatches: 0, privateWins: 0, lastMatchAt: 0 },
    missions: { date: null, games: 0, correct: 0, claimed: [] },
    reported: [], roomCode: "QZ-1000",
    feat: { friendCode: "", friends: [], challenges: [], tournament: {},
            settings: { music: true, sfx: true, vibrate: true, reduceMotion: false },
            onboarded: false, liveReminder: false, blockedChat: [],
            matches: 0, wins: 0, liveCounted: [] },
    v18: { weekly: { weekStart: null, totalScore: 0, days: {}, tourDates: [] },
           weeklyPrev: null,
           counters: { date: null, week: null, games: 0, correct: 0, soloWins: 0, tourDays: 0, liveMatches: 0, challengeGames: 0 },
           countersDay: { date: null, games: 0, correct: 0, soloWins: 0, liveMatches: 0, challengeGames: 0 },
           missionClaims: { day: { date: null, ids: [] }, week: { week: null, ids: [] } },
           ownedEntrance: ["none"], equippedEntrance: "none",
           mirrorFrame: null, mirrorBg: null, badges: {},
           flags: { perfectSolo: false, liveChampion: false, liveMatchesTotal: 0 },
           guessStreak: 0, bestGuessStreak: 0, liveCounted: [], installed: false,
           season: { month: null, soloGames: 0, correct: 0, tourDays: [], claims: [] } }
  };
}

function sanitizeFeat(f, prev) {
  f = (f && typeof f === "object") ? f : {};
  const out = defaultProfile("").feat;
  out.friendCode = /^SQ-[A-Z0-9]{6}$/.test(str(f.friendCode, 12)) ? f.friendCode
    : (prev && prev.friendCode) || "";
  out.friends = Array.isArray(f.friends) ? f.friends.slice(0, 100).map(x => ({
    code: str(x && x.code, 12), name: str(x && x.name, 24),
    w: num(x && x.w, 100000), l: num(x && x.l, 100000), d: num(x && x.d, 100000)
  })).filter(x => x.code) : [];
  out.challenges = Array.isArray(f.challenges) ? f.challenges.slice(0, 50).map(x => ({
    code: str(x && x.code, 16), friendCode: str(x && x.friendCode, 12),
    friendName: str(x && x.friendName, 24),
    myScore: num(x && x.myScore, 100000), myCorrect: num(x && x.myCorrect, 100),
    oppScore: (x && x.oppScore == null) ? null : num(x.oppScore, 100000),
    result: ["win", "lose", "draw"].includes(x && x.result) ? x.result : null,
    winCounted: !!(x && x.winCounted), date: dateStr(x && x.date)
  })).filter(x => x.code) : [];
  out.tournament = {};
  if (f.tournament && typeof f.tournament === "object") {
    Object.keys(f.tournament).filter(k => dateStr(k)).sort().slice(-60).forEach(k => {
      const r = f.tournament[k] || {};
      out.tournament[k] = { score: num(r.score, 100000), correct: num(r.correct, 100),
                            prize: num(r.prize, 100000), rank: num(r.rank, 100000) };
    });
  }
  const st = (f.settings && typeof f.settings === "object") ? f.settings : {};
  /* v36: reduceMotion/onboarded/liveReminder/blockedChat must survive
     sync — dropping them reset the player's settings on every sync. */
  out.settings = { music: st.music !== false, sfx: st.sfx !== false,
    vibrate: st.vibrate !== false, reduceMotion: st.reduceMotion === true };
  out.onboarded = f.onboarded === true;
  out.liveReminder = f.liveReminder === true;
  out.blockedChat = Array.isArray(f.blockedChat)
    ? [...new Set(f.blockedChat.map(x => nameKey(x)).filter(x => x && x.length <= 24))].slice(0, 100)
    : [];
  out.matches = num(f.matches, 1000000);
  out.wins = num(f.wins, 1000000);
  out.liveCounted = Array.isArray(f.liveCounted)
    ? f.liveCounted.filter(x => typeof x === "string").map(x => x.slice(0, 64)).slice(-40) : [];
  return out;
}

function sanitizeV18(v) {
  v = (v && typeof v === "object") ? v : {};
  const out = defaultProfile("").v18;
  const w = (v.weekly && typeof v.weekly === "object") ? v.weekly : {};
  out.weekly.weekStart = dateStr(w.weekStart);
  out.weekly.totalScore = num(w.totalScore, 1000000);
  out.weekly.days = {};
  if (w.days && typeof w.days === "object")
    Object.keys(w.days).filter(k => dateStr(k)).slice(0, 7)
      .forEach(k => { out.weekly.days[k] = num(w.days[k], 100000); });
  out.weekly.tourDates = Array.isArray(w.tourDates)
    ? w.tourDates.filter(k => dateStr(k)).slice(0, 7) : [];
  if (v.weeklyPrev && typeof v.weeklyPrev === "object" && dateStr(v.weeklyPrev.weekStart))
    out.weeklyPrev = { weekStart: v.weeklyPrev.weekStart, totalScore: num(v.weeklyPrev.totalScore, 1000000) };
  const cnt = (c, keys) => {
    c = (c && typeof c === "object") ? c : {};
    const o = { date: dateStr(c.date) };
    if ("week" in c || keys.includes("tourDays")) o.week = dateStr(c.week);
    keys.forEach(k => { o[k] = num(c[k], 1000000); });
    return o;
  };
  out.counters = cnt(v.counters, ["games", "correct", "soloWins", "tourDays", "liveMatches", "challengeGames"]);
  out.countersDay = cnt(v.countersDay, ["games", "correct", "soloWins", "liveMatches", "challengeGames"]);
  const mc = (v.missionClaims && typeof v.missionClaims === "object") ? v.missionClaims : {};
  const claims = (c, keyName) => {
    c = (c && typeof c === "object") ? c : {};
    const o = { ids: Array.isArray(c.ids)
      ? c.ids.filter(x => typeof x === "string").map(x => x.slice(0, 32)).slice(0, 20) : [] };
    o[keyName] = dateStr(c[keyName]);
    return o;
  };
  out.missionClaims = { day: claims(mc.day, "date"), week: claims(mc.week, "week") };
  out.ownedEntrance = pickList(v.ownedEntrance, ENTRANCES, ENTRANCES.length);
  if (!out.ownedEntrance.includes("none")) out.ownedEntrance.unshift("none");
  out.equippedEntrance = pickOne(v.equippedEntrance, ENTRANCES, "none");
  if (!out.ownedEntrance.includes(out.equippedEntrance)) out.equippedEntrance = "none";
  out.mirrorFrame = pickOne(v.mirrorFrame, FRAMES, null);
  out.mirrorBg = pickOne(v.mirrorBg, BGS, null);
  out.badges = {};
  if (v.badges && typeof v.badges === "object")
    BADGES.forEach(id => {
      const b = v.badges[id];
      if (b && typeof b === "object" && dateStr(b.date)) out.badges[id] = { date: b.date };
    });
  const fl = (v.flags && typeof v.flags === "object") ? v.flags : {};
  out.flags = { perfectSolo: !!fl.perfectSolo, liveChampion: !!fl.liveChampion,
                liveMatchesTotal: num(fl.liveMatchesTotal, 1000000) };
  out.guessStreak = num(v.guessStreak, 100000);
  out.bestGuessStreak = num(v.bestGuessStreak, 100000);
  out.liveCounted = Array.isArray(v.liveCounted)
    ? v.liveCounted.filter(x => typeof x === "string").map(x => x.slice(0, 64)).slice(-40) : [];
  out.installed = !!v.installed;
  const se = (v.season && typeof v.season === "object") ? v.season : {};
  out.season = {
    month: (typeof se.month === "string" && /^\d{4}-\d{2}$/.test(se.month)) ? se.month : null,
    soloGames: num(se.soloGames, 100000), correct: num(se.correct, 1000000),
    tourDays: Array.isArray(se.tourDays) ? se.tourDays.filter(k => dateStr(k)).slice(0, 31) : [],
    claims: Array.isArray(se.claims)
      ? [...new Set(se.claims.filter(x => typeof x === "string" && /^season-[a-z0-9-]{1,24}$/.test(x)))].slice(0, 20) : []
  };
  return out;
}

/* client ပို့သော profile ကို သန့်စင်သည် (cap များပါ) — prev က server မှာရှိပြီးသား */
export function sanitizeProfile(p, prev) {
  p = (p && typeof p === "object") ? p : {};
  const out = defaultProfile(prev ? prev.name : "");
  out.name = prev ? prev.name : normalizeName(p.name);
  out.character = pickOne(p.character, CHARACTERS, prev ? prev.character : "taikpon");
  /* avatar meta is server-owned (avatar-set/remove only); sync cannot forge it */
  out.avatarVersion = prev ? num(prev.avatarVersion, 9999999999999) : 0;
  out.avatarUpdatedAt = prev ? num(prev.avatarUpdatedAt, 9999999999999) : 0;
  out.coins = num(p.coins, ACCT_CFG.coinsHardCap);
  out.xp = num(p.xp, 1000000);
  out.games = num(p.games, 1000000);
  out.correctTotal = num(p.correctTotal, 10000000);
  out.answeredTotal = num(p.answeredTotal, 10000000);
  out.bestScore = num(p.bestScore, 1000000);
  const lf = (p.lifelines && typeof p.lifelines === "object") ? p.lifelines : {};
  out.lifelines = { fifty: num(lf.fifty, 999), time: num(lf.time, 999) };
  out.ownedCosmetics = pickList(p.ownedCosmetics, COSMETICS, COSMETICS.length);
  out.equippedCosmetic = pickOne(p.equippedCosmetic, COSMETICS, null);
  if (!out.ownedCosmetics.includes(out.equippedCosmetic)) out.equippedCosmetic = null;
  out.ownedPoses = pickList(p.ownedPoses, POSES, POSES.length);
  if (!out.ownedPoses.includes("wave")) out.ownedPoses.unshift("wave");
  out.equippedPose = pickOne(p.equippedPose, POSES, "wave");
  if (!out.ownedPoses.includes(out.equippedPose)) out.equippedPose = "wave";
  out.ownedFrames = pickList(p.ownedFrames, FRAMES, FRAMES.length);
  if (!out.ownedFrames.includes("gold")) out.ownedFrames.unshift("gold");
  out.equippedFrame = pickOne(p.equippedFrame, FRAMES, "gold");
  if (!out.ownedFrames.includes(out.equippedFrame)) out.equippedFrame = "gold";
  out.ownedBgs = pickList(p.ownedBgs, BGS, BGS.length);
  if (!out.ownedBgs.includes("indigo")) out.ownedBgs.unshift("indigo");
  out.equippedBg = pickOne(p.equippedBg, BGS, "indigo");
  if (!out.ownedBgs.includes(out.equippedBg)) out.equippedBg = "indigo";
  const d = (p.daily && typeof p.daily === "object") ? p.daily : {};
  out.daily = { lastClaim: dateStr(d.lastClaim), streakDay: num(d.streakDay, 3650) };
  const m = (p.missions && typeof p.missions === "object") ? p.missions : {};
  out.missions = { date: dateStr(m.date), games: num(m.games, 10000),
    correct: num(m.correct, 100000),
    claimed: Array.isArray(m.claimed)
      ? m.claimed.filter(x => typeof x === "string").map(x => x.slice(0, 32)).slice(0, 20) : [] };
  out.reported = Array.isArray(p.reported)
    ? [...new Set(p.reported.map(x => num(x, 100000)).filter(x => x > 0))].slice(0, 500) : [];
  out.roomCode = /^QZ-\d{4}$/.test(str(p.roomCode, 8)) ? p.roomCode
    : (prev ? prev.roomCode : "QZ-1000");
  const ss = (prev && prev.serverStats) || {};
  out.serverStats = { duelMatches: num(ss.duelMatches, 1000000),
    duelWins: num(ss.duelWins, 1000000), duelLosses: num(ss.duelLosses, 1000000),
    duelDraws: num(ss.duelDraws, 1000000), privateMatches: num(ss.privateMatches, 1000000),
    privateWins: num(ss.privateWins, 1000000), lastMatchAt: num(ss.lastMatchAt, 9999999999999) };
  out.feat = sanitizeFeat(p.feat, prev ? prev.feat : null);
  out.v18 = sanitizeV18(p.v18);
  return out;
}

/* sync delta ကို server profile နှင့် နှိုင်း၍ clamp လုပ်သည်။
   ပြန်ပေးသည် { profile, coinDelta, clamped: [field...] } */
export function clampSync(prev, next, ledger, now) {
  const clamped = [];
  const hourAgo = now - 3600 * 1000;
  const recent = (ledger || []).filter(e => e.at > hourAgo);
  const gainedHour = recent.filter(e => e.delta > 0).reduce((a, e) => a + e.delta, 0);
  const lostHour = recent.filter(e => e.delta < 0).reduce((a, e) => a - e.delta, 0);

  let delta = next.coins - prev.coins;
  if (delta > 0) {
    const cap = Math.min(ACCT_CFG.coinGainPerSync,
      Math.max(0, ACCT_CFG.coinGainPerHour - gainedHour));
    if (delta > cap) { delta = cap; clamped.push("coins"); }
  } else if (delta < 0) {
    const cap = Math.min(ACCT_CFG.coinLossPerSync,
      Math.max(0, ACCT_CFG.coinLossPerHour - lostHour));
    if (-delta > cap) { delta = -cap; clamped.push("coins"); }
  }
  next.coins = Math.max(0, Math.min(ACCT_CFG.coinsHardCap, prev.coins + delta));

  /* monotonic stats — လျော့လို့မရ၊ တစ်ကြိမ်တက်နှုန်း cap ပါ */
  const mono = [["xp", 1000], ["games", 5], ["correctTotal", 100],
                ["answeredTotal", 120], ["bestScore", 100000]];
  mono.forEach(([k, cap]) => {
    if (next[k] < prev[k]) { next[k] = prev[k]; clamped.push(k); }
    else if (next[k] - prev[k] > cap) { next[k] = prev[k] + cap; clamped.push(k); }
  });
  if (next.answeredTotal < next.correctTotal) next.answeredTotal = next.correctTotal;
  /* lifeline တစ်ကြိမ် +၆ ထက်မပို (ဆိုင် တစ်ခါဝယ် +၃) */
  ["fifty", "time"].forEach(k => {
    const gain = next.lifelines[k] - prev.lifelines[k];
    if (gain > 0 && delta >= 0) {
      next.lifelines[k] = prev.lifelines[k]; clamped.push("lifelines." + k);
    } else if (gain > 6) {
      next.lifelines[k] = prev.lifelines[k] + 6; clamped.push("lifelines." + k);
    }
  });
  /* owned ပစ္စည်း တစ်ကြိမ် အသစ် ၃ ခုထက်မပို */
  const ownCap = (nextList, prevList, field) => {
    const added = nextList.filter(x => !prevList.includes(x));
    if (added.length && delta >= 0) {
      next[field] = prevList.slice();
      clamped.push(field);
    } else if (added.length > 3) {
      next[field] = prevList.concat(added.slice(0, 3));
      clamped.push(field);
    }
  };
  ownCap(next.ownedCosmetics, prev.ownedCosmetics, "ownedCosmetics");
  ownCap(next.ownedPoses, prev.ownedPoses, "ownedPoses");
  ownCap(next.ownedFrames, prev.ownedFrames, "ownedFrames");
  ownCap(next.ownedBgs, prev.ownedBgs, "ownedBgs");
  ownCap(next.v18.ownedEntrance, prev.v18.ownedEntrance, "ownedEntrance");
  if (!next.ownedCosmetics.includes(next.equippedCosmetic)) next.equippedCosmetic = null;
  if (!next.ownedPoses.includes(next.equippedPose)) next.equippedPose = "wave";
  if (!next.ownedFrames.includes(next.equippedFrame)) next.equippedFrame = "gold";
  if (!next.ownedBgs.includes(next.equippedBg)) next.equippedBg = "indigo";
  if (!next.v18.ownedEntrance.includes(next.v18.equippedEntrance)) next.v18.equippedEntrance = "none";
  /* weekly score — အပတ်တူရင် monotonic + cap */
  if (next.v18.weekly.weekStart && next.v18.weekly.weekStart === prev.v18.weekly.weekStart) {
    if (next.v18.weekly.totalScore < prev.v18.weekly.totalScore) {
      next.v18.weekly.totalScore = prev.v18.weekly.totalScore; clamped.push("weekly");
    } else if (next.v18.weekly.totalScore - prev.v18.weekly.totalScore > 20000) {
      next.v18.weekly.totalScore = prev.v18.weekly.totalScore + 20000; clamped.push("weekly");
    }
  }
  /* season counters monotonic within the same month */
  if (next.v18.season.month && next.v18.season.month === prev.v18.season.month) {
    [["soloGames", 50], ["correct", 500]].forEach(([k, cap]) => {
      if (next.v18.season[k] < prev.v18.season[k]) { next.v18.season[k] = prev.v18.season[k]; clamped.push("season." + k); }
      else if (next.v18.season[k] - prev.v18.season[k] > cap) { next.v18.season[k] = prev.v18.season[k] + cap; clamped.push("season." + k); }
    });
    const addedClaims = next.v18.season.claims.filter(x => !prev.v18.season.claims.includes(x));
    if (addedClaims.length > 2) {
      next.v18.season.claims = prev.v18.season.claims.concat(addedClaims.slice(0, 2));
      clamped.push("season.claims");
    }
  }
  /* feat stats monotonic */
  ["matches", "wins"].forEach(k => {
    if (next.feat[k] < prev.feat[k]) { next.feat[k] = prev.feat[k]; clamped.push("feat." + k); }
    else if (next.feat[k] - prev.feat[k] > 10) { next.feat[k] = prev.feat[k] + 10; clamped.push("feat." + k); }
  });
  return { profile: next, coinDelta: next.coins - prev.coins, clamped };
}


/* ---------- v30 Web Push (RFC 8291 aes128gcm + VAPID RFC 8292) ----------
   VAPID keypair is generated once and stored in the directory DO
   (private JWK never leaves the server). Payload encryption is the
   standard aes128gcm scheme; subscriptions live on the account
   record (max 5). Sending is best-effort: dead endpoints (404/410)
   are pruned. */
export function b64url(bytes) {
  let bin = "";
  new Uint8Array(bytes).forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64url(str) {
  const b64 = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - b64.length % 4) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function hkdf(ikm, salt, info, len) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info }, key, len * 8);
  return new Uint8Array(bits);
}
export async function vapidKeypair() {
  const kp = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pubRaw = await crypto.subtle.exportKey("raw", kp.publicKey);
  const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  return { publicKey: b64url(pubRaw), privateJwk: privJwk };
}
export async function vapidJwt(vapid, endpoint, nowMs) {
  const aud = new URL(endpoint).origin;
  const enc = o => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({
    aud, exp: Math.floor(nowMs / 1000) + 12 * 3600,
    sub: "https://yanlinnaung98.github.io/Quiz/" });
  const key = await crypto.subtle.importKey("jwk", vapid.privateJwk,
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
  return unsigned + "." + b64url(sig);
}
export async function encryptPushPayload(sub, payloadText) {
  const uaPublic = unb64url(sub.keys.p256dh);
  const authSecret = unb64url(sub.keys.auth);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error("bad_subscription");
  const eph = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic,
    { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const te = new TextEncoder();
  const info = new Uint8Array([...te.encode("WebPush: info\0"), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(shared, authSecret, info, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, te.encode("Content-Encoding: nonce\0"), 12);
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const plain = new Uint8Array([...te.encode(payloadText), 0x02]); /* last-record delimiter */
  const cipher = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce }, aesKey, plain));
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return new Uint8Array([...header, ...cipher]);
}
export function validPushSub(sub) {
  if (!sub || typeof sub !== "object") return null;
  const endpoint = String(sub.endpoint || "");
  let u;
  try { u = new URL(endpoint); } catch (e) { return null; }
  if (u.protocol !== "https:" || endpoint.length > 1024) return null;
  const keys = sub.keys || {};
  try {
    if (unb64url(keys.p256dh).length !== 65) return null;
    if (unb64url(keys.auth).length < 16) return null;
  } catch (e) { return null; }
  return { endpoint, keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) },
           expirationTime: sub.expirationTime || null };
}

/* ---------- account core ---------- */
export class AccountCore {
  constructor(storage, opts = {}) {
    this.storage = storage;
    this.now = opts.now || (() => Date.now());
    this.rng = opts.rng || null;
    this.iterations = opts.iterations || 60000;
    this.callAccount = opts.callAccount || null;     /* (nameKey, action, body) => result */
    this.callDirectory = opts.callDirectory || null; /* (action, body) => result */
    this.adminKeyHash = opts.adminKeyHash || null;   /* env ADMIN_KEY_HASH (sha256 hex) */
    this.pushFetch = opts.pushFetch || null;         /* tests inject; default global fetch */
  }
  async _load() { return (await this.storage.get("account")) || null; }
  /* DO ကို အမည်အလိုက် route လုပ်ထားသော်လည်း အမည်လွဲနေရင် မပေးပါ */
  _nameMismatch(rec, body) {
    return rec && body && body.name && nameKey(body.name) !== rec.nameKey;
  }
  /* v31 launch: optimistic concurrency. Every record carries _v;
     a save based on a stale copy throws SQ_CONFLICT and handle()
     retries the whole action on fresh state. This closes parallel
     register overwrite + parallel wrong-PIN lockout bypass. */
  async _save(rec) {
    const cur = await this.storage.get("account");
    if ((cur ? cur._v || 0 : 0) !== (rec._v || 0)) {
      const e = new Error("sq_conflict"); e.code = "SQ_CONFLICT"; throw e;
    }
    rec._v = (rec._v || 0) + 1;
    await this.storage.put("account", rec);
  }

  async _hashSecret(secret) {
    const salt = hex(randomBytes(16, this.rng));
    return { salt, hash: await pbkdf2(secret, salt, this.iterations), iter: this.iterations };
  }
  async _checkSecret(secret, stored) {
    if (!stored) return false;
    const h = await pbkdf2(secret, stored.salt, stored.iter || this.iterations);
    return timingSafeEqual(h, stored.hash);
  }
  async _newSession(rec) {
    const token = hex(randomBytes(32, this.rng));
    const now = this.now();
    rec.sessions = (rec.sessions || []).filter(s => s.exp > now);
    rec.sessions.push({ hash: await sha256(token), created: now, exp: now + ACCT_CFG.sessionTtlMs });
    if (rec.sessions.length > ACCT_CFG.maxSessions)
      rec.sessions = rec.sessions.slice(-ACCT_CFG.maxSessions);
    return token;
  }
  async _auth(rec, token) {
    if (!rec || typeof token !== "string" || token.length < 32) return false;
    const h = await sha256(token);
    const now = this.now();
    return (rec.sessions || []).some(s => s.exp > now && timingSafeEqual(s.hash, h));
  }

  async register(body) {
    const name = normalizeName(body && body.name);
    const pin = normalizePin(body && body.pin);
    if (!validName(name)) return { status: 400, error: "bad_name" };
    if (!validPin(pin)) return { status: 400, error: "bad_pin" };
    const existing = await this._load();
    if (existing) return { status: 409, error: "name_taken" };
    const now = this.now();
    /* guest migration — local တိုးတက်မှုကို cap ဖြင့် တင်သွင်းသည် */
    let profile = defaultProfile(name);
    if (body.profile && typeof body.profile === "object") {
      profile = sanitizeProfile(body.profile, null);
      profile.name = name;
      profile.coins = Math.min(profile.coins, ACCT_CFG.migrationCoinCap);
      profile.xp = Math.min(profile.xp, ACCT_CFG.migrationXpCap);
    }
    const recoveryCode = genRecoveryCode(this.rng);
    const rec = {
      v: 1, name, nameKey: nameKey(name), createdAt: now,
      pin: await this._hashSecret(pin),
      recovery: await this._hashSecret(normalizeRecovery(recoveryCode)),
      sessions: [], profile,
      ledger: [{ at: now, delta: 0, why: "register:" + profile.coins }],
      loginFails: 0, lockUntil: 0, lastSyncAt: 0
    };
    rec.lastActive = now;
    const token = await this._newSession(rec);
    await this._save(rec);
    await this._touchDirectory(rec);
    return { status: 200, token, recoveryCode, profile: rec.profile };
  }

  async login(body) {
    const pin = normalizePin(body && body.pin);
    const rec = await this._load();
    if (!rec || this._nameMismatch(rec, body)) return { status: 404, error: "no_account" };
    const now = this.now();
    if (rec.lockUntil > now) return { status: 429, error: "locked", retryAfterMs: rec.lockUntil - now };
    if (!validPin(pin) || !(await this._checkSecret(pin, rec.pin))) {
      rec.loginFails = (rec.loginFails || 0) + 1;
      if (rec.loginFails >= ACCT_CFG.loginFailLimit) {
        rec.lockUntil = now + ACCT_CFG.loginLockMs;
        rec.loginFails = 0;
      }
      await this._save(rec);
      return { status: 401, error: "wrong_pin" };
    }
    rec.loginFails = 0; rec.lockUntil = 0; rec.lastActive = now;
    const token = await this._newSession(rec);
    await this._save(rec);
    await this._touchDirectory(rec);
    return { status: 200, token, profile: rec.profile };
  }

  async recover(body) {
    const code = normalizeRecovery(body && body.recoveryCode);
    const newPin = normalizePin(body && body.newPin);
    const rec = await this._load();
    if (!rec || this._nameMismatch(rec, body)) return { status: 404, error: "no_account" };
    const now = this.now();
    if (rec.lockUntil > now) return { status: 429, error: "locked", retryAfterMs: rec.lockUntil - now };
    if (!validPin(newPin)) return { status: 400, error: "bad_pin" };
    if (!code || !(await this._checkSecret(code, rec.recovery))) {
      rec.loginFails = (rec.loginFails || 0) + 1;
      if (rec.loginFails >= ACCT_CFG.loginFailLimit) {
        rec.lockUntil = now + ACCT_CFG.loginLockMs;
        rec.loginFails = 0;
      }
      await this._save(rec);
      return { status: 401, error: "wrong_recovery" };
    }
    rec.pin = await this._hashSecret(newPin);
    const recoveryCode = genRecoveryCode(this.rng);   /* code အဟောင်း သုံးပြီးရင် အသစ်ထုတ် */
    rec.recovery = await this._hashSecret(normalizeRecovery(recoveryCode));
    rec.sessions = [];                                 /* session အဟောင်းအားလုံး ပယ်ဖျက် */
    rec.loginFails = 0; rec.lockUntil = 0;
    const token = await this._newSession(rec);
    await this._save(rec);
    return { status: 200, token, recoveryCode, profile: rec.profile };
  }

  async me(body) {
    const rec = await this._load();
    if (!rec || this._nameMismatch(rec, body)) return { status: 404, error: "no_account" };
    if (!(await this._auth(rec, body && body.token))) return { status: 401, error: "bad_token" };
    if (this.now() - (rec.lastActive || 0) > 5 * 60 * 1000) {
      rec.lastActive = this.now();
      await this._save(rec);
      await this._touchDirectory(rec);
    }
    return { status: 200, profile: rec.profile };
  }

  async sync(body) {
    const rec = await this._load();
    if (!rec || this._nameMismatch(rec, body)) return { status: 404, error: "no_account" };
    if (!(await this._auth(rec, body && body.token))) return { status: 401, error: "bad_token" };
    const now = this.now();
    if (now - (rec.lastSyncAt || 0) < ACCT_CFG.syncMinIntervalMs)
      return { status: 200, profile: rec.profile, throttled: true };
    const next = sanitizeProfile(body.profile, rec.profile);
    const { profile, coinDelta, clamped } = clampSync(rec.profile, next, rec.ledger, now);
    rec.profile = profile;
    rec.lastSyncAt = now; rec.lastActive = now;
    if (coinDelta !== 0) {
      rec.ledger = (rec.ledger || []).filter(e => e.at > now - 24 * 3600 * 1000);
      rec.ledger.push({ at: now, delta: coinDelta, why: str(body.why, 24) || "sync" });
      if (rec.ledger.length > 200) rec.ledger = rec.ledger.slice(-200);
    }
    await this._save(rec);
    await this._touchDirectory(rec);
    return { status: 200, profile: rec.profile, coinDelta, clamped };
  }

  async logout(body) {
    const rec = await this._load();
    if (!rec || this._nameMismatch(rec, body)) return { status: 404, error: "no_account" };
    const token = body && body.token;
    if (typeof token === "string") {
      const h = await sha256(token);
      rec.sessions = (rec.sessions || []).filter(s => !timingSafeEqual(s.hash, h));
      await this._save(rec);
    }
    return { status: 200, ok: true };
  }

  /* ---------- v36 account deletion (Play policy) ----------
     Requires a valid session AND the account PIN re-entered, so a
     borrowed unlocked phone cannot delete the account. Deletes the
     account record (profile, coins, avatar photo, sessions, push
     subscriptions) and asks the directory to purge every reference
     it holds (index, reports, challenges, invites, orders, avatar
     + chat reports, tournament attempts). Friends' own lists keep
     only the nameKey; those rows resolve to a nameless fallback and
     int-friend-remove is sent to each known friend. Audit keeps an
     anonymised counter only — no name. */
  async accountDelete(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (body && body.confirm !== "DELETE")
      return { status: 400, error: "confirm_required" };
    const pin = normalizePin(body && body.pin);
    const now = this.now();
    if (rec.lockUntil > now)
      return { status: 429, error: "locked", retryAfterMs: rec.lockUntil - now };
    if (!validPin(pin) || !(await this._checkSecret(pin, rec.pin))) {
      rec.loginFails = (rec.loginFails || 0) + 1;
      if (rec.loginFails >= ACCT_CFG.loginFailLimit) {
        rec.lockUntil = now + ACCT_CFG.loginLockMs;
        rec.loginFails = 0;
      }
      await this._save(rec);
      return { status: 401, error: "wrong_pin" };
    }
    const soc = this._social(rec);
    const peers = [...new Set([...soc.friends, ...soc.incoming, ...soc.outgoing])];
    if (this.callDirectory) {
      try { await this.callDirectory("dir-account-purge", { nameKey: rec.nameKey }); }
      catch (e) { /* directory purge is retried by admin export check; account still deleted */ }
    }
    if (this.callAccount) {
      for (const k of peers.slice(0, 100)) {
        try { await this.callAccount(k, "int-friend-remove", { fromKey: rec.nameKey }); }
        catch (e) {}
      }
    }
    await this.storage.delete("account");
    return { status: 200, ok: true, deleted: true };
  }

  /* ---------- v36 chat report (account side) ----------
     Reporter must be signed in (guests can still block locally in
     the client; a report needs an accountable reporter). The
     reported message text is stored for admin review, capped and
     deduped per reporter+message in the directory. */
  async chatReport(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    if (!targetKey || targetKey === rec.nameKey)
      return { status: 400, error: "bad_target" };
    if (this._social(rec).blocked.includes(targetKey))
      return { status: 403, error: "you_blocked" };
    if (!this.callDirectory)
      return { status: 501, error: "friends_not_deployed" };
    const text = String(body && body.text || "")
      .replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
    const reason = String(body && body.reason || "")
      .replace(/\s+/g, " ").trim().slice(0, 120);
    return this.callDirectory("dir-chat-report", {
      targetKey, targetName: normalizeName(body && body.target),
      reporterKey: rec.nameKey, reporterName: rec.name, text, reason });
  }

  /* ---------- v28 profile photo ---------- */
  _avatarMeta(rec) {
    const v = (rec.avatar && rec.avatar.version) || 0;
    return { avatarVersion: v, avatarUrl: avatarUrl(rec.name, v),
             avatarUpdatedAt: (rec.avatar && rec.avatar.updatedAt) || 0 };
  }
  async avatarSet(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const raw = String(body && body.jpegBase64 || "").replace(/^data:image\/jpeg;base64,/, "");
    const decoded = decodeAvatarJpeg(raw);
    if (!decoded) return { status: 400, error: "bad_avatar" };
    const now = this.now();
    const prev = rec.avatar || {};
    const log = (Array.isArray(prev.uploadLog) ? prev.uploadLog : [])
      .filter(t => t > now - 3600 * 1000);
    if (log.length && now - log[log.length - 1] < ACCT_CFG.avatarMinIntervalMs)
      return { status: 429, error: "avatar_rate_limit" };
    if (log.length >= ACCT_CFG.avatarUploadsPerHour)
      return { status: 429, error: "avatar_rate_limit" };
    const version = Math.max(now, (prev.version || 0) + 1);
    rec.avatar = { jpegBase64: raw, version, updatedAt: now,
                   bytes: decoded.bytes, uploadLog: [...log, now] };
    rec.profile.avatarVersion = version;
    rec.profile.avatarUpdatedAt = now;
    rec.lastActive = now;
    await this._save(rec);
    await this._touchDirectory(rec);
    return { status: 200, ok: true, profile: rec.profile, ...this._avatarMeta(rec),
             bytes: decoded.bytes };
  }
  async avatarRemove(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const log = rec.avatar && Array.isArray(rec.avatar.uploadLog) ? rec.avatar.uploadLog : [];
    rec.avatar = { jpegBase64: null, version: 0, updatedAt: this.now(), bytes: 0, uploadLog: log };
    rec.profile.avatarVersion = 0;
    rec.profile.avatarUpdatedAt = rec.avatar.updatedAt;
    await this._save(rec);
    await this._touchDirectory(rec);
    if (this.callDirectory) {
      try { await this.callDirectory("dir-avatar-clear-reports", { nameKey: rec.nameKey }); } catch (e) {}
    }
    return { status: 200, ok: true, profile: rec.profile, ...this._avatarMeta(rec) };
  }
  async avatarReport(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    if (!targetKey || targetKey === rec.nameKey) return { status: 400, error: "bad_target" };
    if (this._social(rec).blocked.includes(targetKey)) return { status: 403, error: "you_blocked" };
    if (!this.callDirectory || !this.callAccount)
      return { status: 501, error: "friends_not_deployed" };
    const dir = await this.callDirectory("dir-get", { nameKey: targetKey });
    if (!dir.entry || !dir.entry.avatarVersion)
      return { status: 404, error: "avatar_not_found" };
    const chk = await this.callAccount(targetKey, "int-check-block", { fromKey: rec.nameKey });
    if (chk && chk.blocked) return { status: 403, error: "blocked_by_target" };
    const reason = String(body && body.reason || "").replace(/\s+/g, " ").trim().slice(0, 120);
    return this.callDirectory("dir-avatar-report", {
      targetKey, targetName: dir.entry.name, version: dir.entry.avatarVersion,
      reporterKey: rec.nameKey, reporterName: rec.name, reason
    });
  }
  /* public GET /avatar/<name> — index.js converts base64 to image bytes */
  async avatarGet(body) {
    const rec = await this._load();
    if (!rec || this._nameMismatch(rec, body) || !rec.avatar || !rec.avatar.jpegBase64)
      return { status: 404, error: "avatar_not_found" };
    return { status: 200, jpegBase64: rec.avatar.jpegBase64,
             version: rec.avatar.version, bytes: rec.avatar.bytes || 0,
             updatedAt: rec.avatar.updatedAt || 0 };
  }
  async intAvatarRemoveAdmin(body) {
    const rec = await this._load();
    if (!rec) return { status: 404, error: "no_account" };
    const had = !!(rec.avatar && rec.avatar.jpegBase64);
    const log = rec.avatar && Array.isArray(rec.avatar.uploadLog) ? rec.avatar.uploadLog : [];
    rec.avatar = { jpegBase64: null, version: 0, updatedAt: this.now(), bytes: 0, uploadLog: log };
    rec.profile.avatarVersion = 0;
    rec.profile.avatarUpdatedAt = rec.avatar.updatedAt;
    await this._save(rec);
    await this._touchDirectory(rec);
    return { status: 200, ok: true, hadAvatar: had, name: rec.name };
  }

  /* ---------- Step 2: online friends + async challenge ---------- */
  _social(rec) {
    if (!rec.social || typeof rec.social !== "object")
      rec.social = { friends: [], incoming: [], outgoing: [], blocked: [], tally: {} };
    ["friends", "incoming", "outgoing", "blocked"].forEach(k => {
      if (!Array.isArray(rec.social[k])) rec.social[k] = [];
    });
    if (!rec.social.tally || typeof rec.social.tally !== "object") rec.social.tally = {};
    return rec.social;
  }
  _publicOf(rec) {
    const v = (rec.avatar && rec.avatar.version) || rec.profile.avatarVersion || 0;
    return { name: rec.name, level: Math.floor((rec.profile.xp || 0) / 500) + 1,
             character: rec.profile.character, lastActive: rec.lastActive || rec.createdAt,
             avatarVersion: v, avatarUrl: avatarUrl(rec.name, v) };
  }
  async _touchDirectory(rec) {
    if (!this.callDirectory) return;
    try {
      await this.callDirectory("dir-upsert", { nameKey: rec.nameKey, ...this._publicOf(rec),
        reported: (rec.profile && rec.profile.reported) || [] });
    } catch (e) { /* directory မရလည်း account အလုပ်မပျက် */ }
  }
  async _authed(body) {
    const rec = await this._load();
    if (!rec || this._nameMismatch(rec, body)) return { err: { status: 404, error: "no_account" } };
    if (!(await this._auth(rec, body && body.token))) return { err: { status: 401, error: "bad_token" } };
    return { rec };
  }
  _relStatus(soc, key) {
    if (soc.blocked.includes(key)) return "blocked";
    if (soc.friends.includes(key)) return "friend";
    if (soc.incoming.includes(key)) return "incoming";
    if (soc.outgoing.includes(key)) return "outgoing";
    return "none";
  }

  async friendsSearch(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const q = nameKey(body && body.query);
    if (q.length < 2) return { status: 400, error: "query_short" };
    if (!this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    const r = await this.callDirectory("dir-search", { q });
    const soc = this._social(rec);
    const out = [];
    for (const e of (r.entries || [])) {
      if (e.nameKey === rec.nameKey) continue;
      /* ကိုယ့်ကို block ထားသူကို မပြပါ (privacy) */
      if (this.callAccount) {
        const chk = await this.callAccount(e.nameKey, "int-check-block", { fromKey: rec.nameKey });
        if (chk && chk.blocked) continue;
      }
      out.push({ name: e.name, level: e.level, character: e.character,
                 lastActive: e.lastActive, avatarVersion: e.avatarVersion || 0,
                 avatarUrl: avatarUrl(e.name, e.avatarVersion || 0),
                 status: this._relStatus(soc, e.nameKey) });
      if (out.length >= 10) break;
    }
    return { status: 200, results: out };
  }

  async friendRequest(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    if (!targetKey || targetKey === rec.nameKey) return { status: 400, error: "bad_target" };
    const soc = this._social(rec);
    if (soc.blocked.includes(targetKey)) return { status: 403, error: "you_blocked" };
    if (soc.friends.includes(targetKey)) return { status: 409, error: "already_friends" };
    if (soc.incoming.includes(targetKey)) return { status: 409, error: "already_incoming" };
    if (soc.outgoing.includes(targetKey)) return { status: 409, error: "already_sent" };
    if (soc.outgoing.length >= 50) return { status: 429, error: "too_many_requests" };
    if (!this.callAccount || !this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    const dir = await this.callDirectory("dir-get", { nameKey: targetKey });
    if (!dir.entry) return { status: 404, error: "target_not_found" };
    const add = await this.callAccount(targetKey, "int-request-add", { fromKey: rec.nameKey, fromName: rec.name });
    if (!add || add.status !== 200) return add || { status: 502, error: "peer_failed" };
    soc.outgoing.push(targetKey);
    rec.lastActive = this.now();
    await this._save(rec);
    return { status: 200, ok: true, target: dir.entry.name };
  }

  async friendRespond(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const fromKey = nameKey(body && body.from);
    const accept = !!(body && body.accept);
    const soc = this._social(rec);
    if (!soc.incoming.includes(fromKey)) return { status: 404, error: "no_request" };
    soc.incoming = soc.incoming.filter(k => k !== fromKey);
    if (accept) {
      if (soc.friends.length >= 100) return { status: 429, error: "friends_full" };
      if (!soc.friends.includes(fromKey)) soc.friends.push(fromKey);
      if (this.callAccount) {
        await this.callAccount(fromKey, "int-friend-accept", { fromKey: rec.nameKey });
      }
    } else if (this.callAccount) {
      await this.callAccount(fromKey, "int-request-remove", { fromKey: rec.nameKey });
    }
    rec.lastActive = this.now();
    await this._save(rec);
    return { status: 200, ok: true, accepted: accept };
  }

  async friendRemove(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    const soc = this._social(rec);
    soc.friends = soc.friends.filter(k => k !== targetKey);
    soc.outgoing = soc.outgoing.filter(k => k !== targetKey);
    soc.incoming = soc.incoming.filter(k => k !== targetKey);
    await this._save(rec);
    if (this.callAccount)
      await this.callAccount(targetKey, "int-friend-remove", { fromKey: rec.nameKey });
    return { status: 200, ok: true };
  }

  async friendBlock(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    if (!targetKey || targetKey === rec.nameKey) return { status: 400, error: "bad_target" };
    const soc = this._social(rec);
    soc.friends = soc.friends.filter(k => k !== targetKey);
    soc.incoming = soc.incoming.filter(k => k !== targetKey);
    soc.outgoing = soc.outgoing.filter(k => k !== targetKey);
    if (!soc.blocked.includes(targetKey)) soc.blocked.push(targetKey);
    await this._save(rec);
    if (this.callAccount)
      await this.callAccount(targetKey, "int-friend-remove", { fromKey: rec.nameKey });
    return { status: 200, ok: true };
  }

  async friendUnblock(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    const soc = this._social(rec);
    soc.blocked = soc.blocked.filter(k => k !== targetKey);
    await this._save(rec);
    return { status: 200, ok: true };
  }

  async _publicList(keys, hideAvatar) {
    if (!keys.length || !this.callDirectory) return keys.map(k => ({ name: k, level: 1, character: "taikpon", lastActive: 0, avatarVersion: 0, avatarUrl: null }));
    const r = await this.callDirectory("dir-get-many", { nameKeys: keys });
    const byKey = {};
    (r.entries || []).forEach(e => { byKey[e.nameKey] = e; });
    return keys.map(k => {
      const e = byKey[k];
      if (!e) return { name: k, level: 1, character: "taikpon", lastActive: 0, avatarVersion: 0, avatarUrl: null };
      const v = hideAvatar ? 0 : (e.avatarVersion || 0);
      return { name: e.name, level: e.level, character: e.character, lastActive: e.lastActive,
               avatarVersion: v, avatarUrl: avatarUrl(e.name, v),
               avatarHidden: !!hideAvatar };
    });
  }

  async friendsState(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const soc = this._social(rec);
    const [friends, incoming, outgoing, blocked] = await Promise.all([
      this._publicList(soc.friends), this._publicList(soc.incoming),
      this._publicList(soc.outgoing), this._publicList(soc.blocked, true)
    ]);
    friends.forEach((f, i) => { f.tally = soc.tally[soc.friends[i]] || { w: 0, l: 0, d: 0 }; });
    let challenges = [];
    if (this.callDirectory) {
      const r = await this.callDirectory("dir-challenges-for",
        { nameKey: rec.nameKey, markSeen: !!(body && body.markSeen) });
      challenges = r.challenges || [];
    }
    return { status: 200, me: this._publicOf(rec), friends, incoming, outgoing, blocked, challenges };
  }

  async notifications(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const soc = this._social(rec);
    let awaiting = 0, unseen = 0;
    if (this.callDirectory) {
      const r = await this.callDirectory("dir-notifications", { nameKey: rec.nameKey });
      awaiting = r.awaiting || 0; unseen = r.unseen || 0;
    }
    return { status: 200, requests: soc.incoming.length, awaiting, unseen,
             total: soc.incoming.length + awaiting + unseen };
  }

  async challengeCreate(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    const soc = this._social(rec);
    if (!soc.friends.includes(targetKey)) return { status: 403, error: "not_friends" };
    if (!this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    const dir = await this.callDirectory("dir-get", { nameKey: targetKey });
    if (!dir.entry) return { status: 404, error: "target_not_found" };
    const r = await this.callDirectory("dir-challenge-create", {
      fromKey: rec.nameKey, fromName: rec.name,
      toKey: targetKey, toName: dir.entry.name
    });
    return r;
  }

  async challengePlay(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    return this.callDirectory("dir-challenge-play",
      { id: String(body && body.id || ""), nameKey: rec.nameKey });
  }

  async challengeSubmit(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    const r = await this.callDirectory("dir-challenge-submit", {
      id: String(body && body.id || ""), nameKey: rec.nameKey,
      answers: Array.isArray(body && body.answers) ? body.answers.slice(0, 10) : []
    });
    /* ဆုရရင် ကိုယ့် profile coin အသစ်ကို ပြန်ပေးသည် (client sync) */
    if (r && r.status === 200 && r.settled && r.rewardFor === rec.nameKey && r.reward > 0) {
      const fresh = await this._load();
      if (fresh) r.profile = fresh.profile;
    }
    return r;
  }

  async challengeDecline(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    return this.callDirectory("dir-challenge-decline",
      { id: String(body && body.id || ""), nameKey: rec.nameKey });
  }

  async liveInviteCreate(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    return this.callDirectory("dir-invite-create",
      { hostKey: rec.nameKey, hostName: rec.name });
  }

  /* invite code ဖြင့် ဝင်သူက guest လည်း ဖြစ်နိုင်သည် — auth မလို၊ code က လျှို့ဝှက်ချက် */
  async liveInviteRedeem(body) {
    if (!this.callDirectory) return { status: 501, error: "friends_not_deployed" };
    return this.callDirectory("dir-invite-redeem",
      { code: String(body && body.code || "").toUpperCase().trim() });
  }

  /* ---------- v30 tournament (account side) ---------- */
  _tourIdentity(rec) {
    return { nameKey: rec.nameKey, name: rec.name,
             character: rec.profile.character,
             avatarVersion: (rec.avatar && rec.avatar.version) ||
               rec.profile.avatarVersion || 0 };
  }
  /* boards are public: guests may view; "me"/attempt only with a
     valid session, so a guest typing someone's name learns nothing
     beyond the public board */
  async tournamentBoard(body) {
    if (!this.callDirectory) return { status: 501, error: "tournament_not_deployed" };
    let me = null, sessionExpired = false;
    if (body && body.token) {
      const rec = await this._load();
      if (rec && !this._nameMismatch(rec, body) && await this._auth(rec, body.token))
        me = this._tourIdentity(rec);
      else sessionExpired = true;
    }
    const r = await this.callDirectory("dir-tournament-board", { me });
    if (r && r.status === 200) r.sessionExpired = sessionExpired;
    return r;
  }
  /* ranked play requires an account — guests cannot start or submit */
  async tournamentStart(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "tournament_not_deployed" };
    const r = await this.callDirectory("dir-tournament-start",
      { me: this._tourIdentity(rec) });
    if (r && r.status === 200 && r.done) {
      const fresh = await this._load();
      if (fresh) r.coins = fresh.profile.coins;
    }
    return r;
  }
  async tournamentAnswer(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "tournament_not_deployed" };
    const r = await this.callDirectory("dir-tournament-answer", {
      me: this._tourIdentity(rec),
      idx: Number(body && body.idx),
      choice: (body && typeof body.choice === "string") ? body.choice.slice(0, 200) : null
    });
    if (r && r.status === 200 && r.done) {
      const fresh = await this._load();
      if (fresh) r.coins = fresh.profile.coins;
    }
    return r;
  }


  /* ---------- v30 private-room reservation (directory registry) ----------
     Server generates the code, so two hosts can never collide on the
     same room; joining by code looks the mode/bots up server-side.
     Guests may reserve too (private rooms were guest-friendly), the
     registry is capped + expiring to bound abuse. */
  async roomCreate(body) {
    if (!this.callDirectory) return { status: 501, error: "rooms_not_deployed" };
    let hostKey = null;
    if (body && body.token) {
      const { rec, err } = await this._authed(body);
      if (!err) hostKey = rec.nameKey;
    }
    return this.callDirectory("dir-room-create", {
      mode: body && body.mode === "duel" ? "duel" : "survival",
      bots: !(body && body.bots === false), hostKey });
  }
  async roomLookup(body) {
    if (!this.callDirectory) return { status: 501, error: "rooms_not_deployed" };
    return this.callDirectory("dir-room-lookup",
      { code: String(body && body.code || "").toUpperCase().trim() });
  }

  /* ---------- v30 Web Push opt-in ---------- */
  async pushConfig(body) {
    const { err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "push_not_deployed" };
    return this.callDirectory("dir-push-config", {});
  }
  async pushSubscribe(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const sub = validPushSub(body && body.subscription);
    if (!sub) return { status: 400, error: "bad_subscription" };
    rec.pushSubs = Array.isArray(rec.pushSubs) ? rec.pushSubs : [];
    rec.pushSubs = rec.pushSubs.filter(x => x.endpoint !== sub.endpoint);
    rec.pushSubs.push({ ...sub, at: this.now() });
    if (rec.pushSubs.length > 5) rec.pushSubs = rec.pushSubs.slice(-5);
    await this._save(rec);
    return { status: 200, ok: true, subscriptions: rec.pushSubs.length };
  }
  async pushUnsubscribe(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    const endpoint = String(body && body.endpoint || "");
    rec.pushSubs = (Array.isArray(rec.pushSubs) ? rec.pushSubs : [])
      .filter(x => x.endpoint !== endpoint);
    await this._save(rec);
    return { status: 200, ok: true, subscriptions: rec.pushSubs.length };
  }
  /* internal: send one notification to all of this account's devices */
  async intPushNotify(body) {
    const rec = await this._load();
    if (!rec || !Array.isArray(rec.pushSubs) || !rec.pushSubs.length)
      return { status: 200, ok: true, sent: 0 };
    if (!this.callDirectory) return { status: 200, ok: true, sent: 0 };
    const cfg = await this.callDirectory("dir-push-config", { withPrivate: true });
    if (!cfg || !cfg.vapid) return { status: 200, ok: true, sent: 0 };
    const payload = JSON.stringify({
      title: String(body && body.title || "ရွှေဉာဏ်စမ်း").slice(0, 80),
      body: String(body && body.body || "").slice(0, 180),
      url: String(body && body.url || "./").slice(0, 200),
      tag: String(body && body.tag || "shwequiz").slice(0, 40) });
    const doFetch = this.pushFetch || fetch;
    let sent = 0;
    const keep = [];
    for (const sub of rec.pushSubs) {
      try {
        const jwt = await vapidJwt(cfg.vapid, sub.endpoint, this.now());
        const bodyBytes = await encryptPushPayload(sub, payload);
        const resp = await doFetch(sub.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream",
            "Content-Encoding": "aes128gcm", TTL: "86400", Urgency: "normal",
            Authorization: "vapid t=" + jwt + ", k=" + cfg.vapid.publicKey },
          body: bodyBytes });
        if (resp.status === 404 || resp.status === 410) continue; /* dead: prune */
        keep.push(sub);
        if (resp.status >= 200 && resp.status < 300) sent++;
      } catch (e) { keep.push(sub); }
    }
    if (keep.length !== rec.pushSubs.length) { rec.pushSubs = keep; await this._save(rec); }
    return { status: 200, ok: true, sent };
  }

  /* ---------- v30 server-recorded duel/private result ----------
     Called DO-to-DO by the room (index.js) at match finish with the
     player's own session token, so stats cannot be forged by sync
     and cannot be recorded for someone else. Idempotent per ref. */
  async intMatchResult(body) {
    const rec = await this._load();
    if (!rec) return { status: 404, error: "no_account" };
    if (!(await this._auth(rec, body && body.token)))
      return { status: 401, error: "bad_token" };
    const ref = String(body && body.ref || "").slice(0, 96);
    if (!ref) return { status: 400, error: "bad_ref" };
    rec.matchRefs = Array.isArray(rec.matchRefs) ? rec.matchRefs : [];
    if (rec.matchRefs.includes(ref))
      return { status: 200, ok: true, already: true, serverStats: rec.profile.serverStats };
    const mode = body.mode === "duel" ? "duel" : "survival";
    const outcome = ["win", "lose", "draw"].includes(body.outcome) ? body.outcome : null;
    if (!outcome) return { status: 400, error: "bad_outcome" };
    const ss = rec.profile.serverStats = Object.assign(
      { duelMatches: 0, duelWins: 0, duelLosses: 0, duelDraws: 0,
        privateMatches: 0, privateWins: 0, lastMatchAt: 0 },
      rec.profile.serverStats || {});
    if (mode === "duel") {
      ss.duelMatches++;
      if (outcome === "win") ss.duelWins++;
      else if (outcome === "lose") ss.duelLosses++;
      else ss.duelDraws++;
    }
    if (body.private) {
      ss.privateMatches++;
      if (outcome === "win") ss.privateWins++;
    }
    ss.lastMatchAt = this.now();
    rec.matchRefs.push(ref);
    if (rec.matchRefs.length > 300) rec.matchRefs = rec.matchRefs.slice(-300);
    rec.lastActive = this.now();
    await this._save(rec);
    return { status: 200, ok: true, serverStats: ss };
  }

  /* ---------- internal (DO-to-DO only; index.js က public route မှာ ပိတ်ထားသည်) ---------- */
  async intCheckBlock(body) {
    const rec = await this._load();
    if (!rec) return { status: 200, blocked: false, exists: false };
    return { status: 200, blocked: this._social(rec).blocked.includes(body && body.fromKey), exists: true };
  }
  async intRequestAdd(body) {
    const rec = await this._load();
    if (!rec) return { status: 404, error: "target_not_found" };
    const soc = this._social(rec);
    const fromKey = body && body.fromKey;
    if (soc.blocked.includes(fromKey)) return { status: 403, error: "blocked_by_target" };
    if (soc.friends.includes(fromKey)) return { status: 409, error: "already_friends" };
    if (soc.incoming.length >= 100) return { status: 429, error: "inbox_full" };
    const isNew = !soc.incoming.includes(fromKey);
    if (isNew) soc.incoming.push(fromKey);
    await this._save(rec);
    if (isNew) { try { await this.intPushNotify({
      title: "သူငယ်ချင်း တောင်းဆိုမှု",
      body: (body && body.fromName ? body.fromName : "ကစားသူတစ်ယောက်") + " က သူငယ်ချင်း ဖြစ်ချင်ပါတယ်",
      url: "./#friends", tag: "friend-request" }); } catch (e) {} }
    return { status: 200, ok: true };
  }
  async intRequestRemove(body) {
    const rec = await this._load(); if (!rec) return { status: 200, ok: true };
    const soc = this._social(rec);
    soc.outgoing = soc.outgoing.filter(k => k !== (body && body.fromKey));
    soc.incoming = soc.incoming.filter(k => k !== (body && body.fromKey));
    await this._save(rec);
    return { status: 200, ok: true };
  }
  async intFriendAccept(body) {
    const rec = await this._load(); if (!rec) return { status: 200, ok: true };
    const soc = this._social(rec);
    const fromKey = body && body.fromKey;
    soc.outgoing = soc.outgoing.filter(k => k !== fromKey);
    soc.incoming = soc.incoming.filter(k => k !== fromKey);
    if (!soc.friends.includes(fromKey) && soc.friends.length < 100) soc.friends.push(fromKey);
    await this._save(rec);
    return { status: 200, ok: true };
  }
  async intFriendRemove(body) {
    const rec = await this._load(); if (!rec) return { status: 200, ok: true };
    const soc = this._social(rec);
    const fromKey = body && body.fromKey;
    soc.friends = soc.friends.filter(k => k !== fromKey);
    soc.incoming = soc.incoming.filter(k => k !== fromKey);
    soc.outgoing = soc.outgoing.filter(k => k !== fromKey);
    await this._save(rec);
    return { status: 200, ok: true };
  }
  /* server coin ဆု — ref တစ်ခုကို တစ်ကြိမ်သာ (idempotent) */
  async intCredit(body) {
    const rec = await this._load();
    if (!rec) return { status: 404, error: "no_account" };
    /* v36 live prize: room DO passes the winner's own session token;
       a credit naming a token must prove it. */
    if (body && body.token && !(await this._auth(rec, body.token)))
      return { status: 401, error: "bad_token" };
    const amount = Math.max(0, Math.min(10000, Math.floor(Number(body && body.amount) || 0)));
    const ref = String(body && body.ref || "").slice(0, 64);
    rec.creditedRefs = Array.isArray(rec.creditedRefs) ? rec.creditedRefs : [];
    if (ref && rec.creditedRefs.includes(ref))
      return { status: 200, ok: true, already: true, coins: rec.profile.coins };
    /* v36 race guard (live prize): the winner's client also adds the
       prize locally and syncs an absolute balance. If that sync landed
       first, the prize is already in the balance — crediting again
       would double it. A sync gain >= amount in the last 2 minutes
       means "already reflected": record the ref and skip. If the gain
       was unrelated, the client's next sync still carries the prize
       (subject to the normal caps), so nothing is lost. */
    if (body && body.guardSyncGain) {
      const recentGain = (rec.ledger || [])
        .filter(e => e.at > this.now() - 120000 && e.delta > 0 &&
                     !String(e.why || "").startsWith("live-prize"))
        .reduce((a, e) => a + e.delta, 0);
      if (recentGain >= amount && amount > 0) {
        if (ref) { rec.creditedRefs.push(ref); if (rec.creditedRefs.length > 200) rec.creditedRefs = rec.creditedRefs.slice(-200); }
        await this._save(rec);
        return { status: 200, ok: true, alreadyReflected: true, coins: rec.profile.coins };
      }
    }
    rec.profile.coins = Math.min(ACCT_CFG.coinsHardCap, rec.profile.coins + amount);
    if (ref) { rec.creditedRefs.push(ref); if (rec.creditedRefs.length > 200) rec.creditedRefs = rec.creditedRefs.slice(-200); }
    const now = this.now();
    rec.ledger = (rec.ledger || []).filter(e => e.at > now - 24 * 3600 * 1000);
    rec.ledger.push({ at: now, delta: amount, why: str(body && body.why, 24) || "reward" });
    await this._save(rec);
    return { status: 200, ok: true, coins: rec.profile.coins };
  }
  async intTally(body) {
    const rec = await this._load(); if (!rec) return { status: 200, ok: true };
    const soc = this._social(rec);
    const oppKey = body && body.oppKey, result = body && body.result;
    const t = soc.tally[oppKey] || { w: 0, l: 0, d: 0 };
    if (result === "win") t.w++; else if (result === "lose") t.l++; else if (result === "draw") t.d++;
    soc.tally[oppKey] = t;
    await this._save(rec);
    return { status: 200, ok: true };
  }

  /* ---------- Step 4: payment orders (user side, account DO) ---------- */
  async orderCreate(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "payment_not_deployed" };
    return this.callDirectory("dir-order-create", {
      nameKey: rec.nameKey, name: rec.name,
      packId: String(body && body.packId || ""),
      method: String(body && body.method || "")
    });
  }
  async orderSubmitSlip(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "payment_not_deployed" };
    return this.callDirectory("dir-order-slip", {
      nameKey: rec.nameKey,
      code: String(body && body.code || "").toUpperCase().trim(),
      slipRef: String(body && body.slipRef || ""),
      senderName: String(body && body.senderName || "")
    });
  }
  async orderCancel(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "payment_not_deployed" };
    return this.callDirectory("dir-order-cancel", {
      nameKey: rec.nameKey, code: String(body && body.code || "").toUpperCase().trim()
    });
  }
  async ordersMine(body) {
    const { rec, err } = await this._authed(body); if (err) return err;
    if (!this.callDirectory) return { status: 501, error: "payment_not_deployed" };
    return this.callDirectory("dir-orders-for", { nameKey: rec.nameKey });
  }

  /* admin coin ညှိခြင်း / order approve credit — delta အပေါင်း/အနှုတ်၊
     ref တစ်ခုကို တစ်ကြိမ်သာ (idempotent)၊ coin ၀ အောက် မဆင်းပါ */
  async intAdjustCoins(body) {
    const rec = await this._load();
    if (!rec) return { status: 404, error: "no_account" };
    const delta = Math.max(-100000, Math.min(100000,
      Math.floor(Number(body && body.delta) || 0)));
    const ref = String(body && body.ref || "").slice(0, 64);
    rec.creditedRefs = Array.isArray(rec.creditedRefs) ? rec.creditedRefs : [];
    if (ref && rec.creditedRefs.includes(ref))
      return { status: 200, ok: true, already: true, coins: rec.profile.coins, applied: 0 };
    const before = rec.profile.coins;
    rec.profile.coins = Math.max(0, Math.min(ACCT_CFG.coinsHardCap, before + delta));
    const applied = rec.profile.coins - before;
    if (ref) { rec.creditedRefs.push(ref); if (rec.creditedRefs.length > 300) rec.creditedRefs = rec.creditedRefs.slice(-300); }
    const now = this.now();
    rec.ledger = (rec.ledger || []).filter(e => e.at > now - 24 * 3600 * 1000);
    rec.ledger.push({ at: now, delta: applied, why: str(body && body.why, 24) || "admin" });
    await this._save(rec);
    return { status: 200, ok: true, coins: rec.profile.coins, applied };
  }
  async intAdminUser(body) {
    const rec = await this._load();
    if (!rec) return { status: 404, error: "no_account" };
    const p = rec.profile;
    return { status: 200, user: {
      name: rec.name, character: p.character, coins: p.coins, xp: p.xp,
      level: Math.floor((p.xp || 0) / 500) + 1,
      games: p.games, correctTotal: p.correctTotal, bestScore: p.bestScore,
      createdAt: rec.createdAt, lastActive: rec.lastActive || rec.createdAt,
      avatarVersion: (rec.avatar && rec.avatar.version) || 0,
      avatarUrl: avatarUrl(rec.name, (rec.avatar && rec.avatar.version) || 0),
      reportedCount: (p.reported || []).length
    } };
  }

  /* ---------- directory DO (directory:main) ---------- */
  async _dirLoad() {
    const d = (await this.storage.get("directory")) ||
      { index: {}, challenges: {}, invites: {} };
    /* Step 4 fields — အဟောင်း directory record မှာလည်း အလုပ်လုပ်စေရန် */
    if (!d.orders || typeof d.orders !== "object") d.orders = {};
    if (!Array.isArray(d.audit)) d.audit = [];
    if (!d.reportsByUser || typeof d.reportsByUser !== "object") d.reportsByUser = {};
    if (!d.avatarReports || typeof d.avatarReports !== "object") d.avatarReports = {};
    if (!d.tournament || typeof d.tournament !== "object" ||
        !d.tournament.days || typeof d.tournament.days !== "object")
      d.tournament = { days: {} };
    if (!d.rooms || typeof d.rooms !== "object") d.rooms = {};
    if (!d.admin || typeof d.admin !== "object")
      d.admin = { sessions: [], fails: 0, lockUntil: 0, keyHash: null };
    if (!Array.isArray(d.admin.sessions)) d.admin.sessions = [];
    if (!Array.isArray(d.clientErrors)) d.clientErrors = [];
    /* v36: chat reports, question-review marks, PII-free analytics */
    if (!d.chatReports || typeof d.chatReports !== "object") d.chatReports = {};
    if (!d.questionReview || typeof d.questionReview !== "object") d.questionReview = {};
    if (!d.analytics || typeof d.analytics !== "object" ||
        !d.analytics.days || typeof d.analytics.days !== "object")
      d.analytics = { days: {} };
    return d;
  }
  _audit(d, action, detail) {
    d.audit.push({ id: this._genId("AU-"), at: this.now(), action, ...detail });
    if (d.audit.length > 500) d.audit = d.audit.slice(-500);
  }
  async _dirSave(d) {
    const cur = await this.storage.get("directory");
    if ((cur ? cur._v || 0 : 0) !== (d._v || 0)) {
      const e = new Error("sq_conflict"); e.code = "SQ_CONFLICT"; throw e;
    }
    d._v = (d._v || 0) + 1;
    await this.storage.put("directory", d);
  }
  _challengeView(c, myKey) {
    const me = c.players[myKey];
    const oppKey = Object.keys(c.players).find(k => k !== myKey);
    const opp = c.players[oppKey];
    const expired = c.status === "open" && this.now() > c.expiresAt;
    return {
      id: c.id, status: expired ? "expired" : c.status,
      createdAt: c.createdAt, expiresAt: c.expiresAt,
      fromMe: c.fromKey === myKey,
      opponent: { name: opp.name, character: opp.character || "taikpon",
                  avatarVersion: opp.avatarVersion || 0,
                  avatarUrl: avatarUrl(opp.name, opp.avatarVersion || 0) },
      myScore: me.score, myCorrect: me.correct, myPlayed: me.score != null,
      oppScore: (c.status === "settled" || me.score != null) ? opp.score : null,
      oppCorrect: (c.status === "settled" || me.score != null) ? opp.correct : null,
      oppPlayed: opp.score != null,
      result: c.status === "settled"
        ? (c.winnerKey === myKey ? "win" : c.winnerKey ? "lose" : "draw") : null,
      reward: c.reward
    };
  }
  async dirUpsert(body) {
    const d = await this._dirLoad();
    d.index[body.nameKey] = { nameKey: body.nameKey, name: body.name,
      level: body.level, character: body.character, lastActive: body.lastActive,
      avatarVersion: num(body.avatarVersion, 9999999999999) };
    if (Array.isArray(body.reported))
      d.reportsByUser[body.nameKey] =
        [...new Set(body.reported.map(x => num(x, 100000)).filter(x => x > 0))].slice(0, 500);
    await this._dirSave(d);
    return { status: 200, ok: true };
  }
  async dirSearch(body) {
    const d = await this._dirLoad();
    const q = body.q;
    const all = Object.values(d.index);
    const exact = all.filter(e => e.nameKey === q);
    const prefix = all.filter(e => e.nameKey !== q && e.nameKey.startsWith(q))
      .sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0));
    return { status: 200, entries: exact.concat(prefix).slice(0, 20) };
  }
  async dirGet(body) {
    const d = await this._dirLoad();
    return { status: 200, entry: d.index[body.nameKey] || null };
  }
  async dirGetMany(body) {
    const d = await this._dirLoad();
    return { status: 200, entries: (body.nameKeys || []).map(k => d.index[k]).filter(Boolean) };
  }
  _genId(prefix) {
    const bytes = randomBytes(6, this.rng);
    return prefix + Array.from(bytes, b => CODE_CHARS[b % CODE_CHARS.length]).join("");
  }
  async dirChallengeCreate(body) {
    const d = await this._dirLoad();
    const now = this.now();
    const active = Object.values(d.challenges).filter(c =>
      c.status === "open" && now <= c.expiresAt &&
      (c.fromKey === body.fromKey || c.toKey === body.fromKey));
    if (active.length >= 20) return { status: 429, error: "too_many_challenges" };
    let id = this._genId("CH-");
    while (d.challenges[id]) id = this._genId("CH-");
    /* မေးခွန်း ၁၀ ခု — server က ရွေးပြီး seed နဲ့အတူ သိမ်းသည် */
    const pool = QUESTIONS.map(q => q.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor((this.rng ? this.rng() : Math.random()) * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const c = {
      id, seed: id, fromKey: body.fromKey, toKey: body.toKey,
      questionIds: pool.slice(0, 10), status: "open",
      createdAt: now, expiresAt: now + 7 * 24 * 3600 * 1000, reward: 200,
      winnerKey: null, seenBy: [],
      players: {
        [body.fromKey]: { name: body.fromName, character: (d.index[body.fromKey] || {}).character || "taikpon",
          avatarVersion: (d.index[body.fromKey] || {}).avatarVersion || 0,
          score: null, correct: null, playedAt: null },
        [body.toKey]: { name: body.toName, character: (d.index[body.toKey] || {}).character || "taikpon",
          avatarVersion: (d.index[body.toKey] || {}).avatarVersion || 0,
          score: null, correct: null, playedAt: null }
      }
    };
    d.challenges[id] = c;
    /* အဟောင်းများ ရှင်းသည် (settled/declined/expired ၃၀ ရက်ကျော်) */
    Object.keys(d.challenges).forEach(k => {
      const x = d.challenges[k];
      if (x.status !== "open" && now - x.createdAt > 30 * 24 * 3600 * 1000) delete d.challenges[k];
    });
    await this._dirSave(d);
    if (this.callAccount) { try { await this.callAccount(body.toKey, "int-push-notify", {
      title: "စိန်ခေါ်မှု အသစ်",
      body: body.fromName + " က ဉာဏ်စမ်း စိန်ခေါ်ထားပါတယ်",
      url: "./#friends", tag: "challenge" }); } catch (e) {} }
    return { status: 200, challenge: this._challengeView(c, body.fromKey) };
  }
  async dirChallengePlay(body) {
    const d = await this._dirLoad();
    const c = d.challenges[body.id];
    if (!c || !c.players[body.nameKey]) return { status: 404, error: "challenge_not_found" };
    if (c.status !== "open") return { status: 409, error: "challenge_closed" };
    if (this.now() > c.expiresAt) return { status: 409, error: "challenge_expired" };
    if (c.players[body.nameKey].score != null) return { status: 409, error: "already_played" };
    const oppKey = Object.keys(c.players).find(k => k !== body.nameKey);
    const oppEntry = d.index[oppKey] || {};
    return { status: 200, id: c.id, seed: c.seed, questionIds: c.questionIds,
             opponent: { name: c.players[oppKey].name,
               character: oppEntry.character || c.players[oppKey].character || "taikpon",
               avatarVersion: oppEntry.avatarVersion || c.players[oppKey].avatarVersion || 0,
               avatarUrl: avatarUrl(c.players[oppKey].name,
                 oppEntry.avatarVersion || c.players[oppKey].avatarVersion || 0) } };
  }
  async dirChallengeSubmit(body) {
    const d = await this._dirLoad();
    const c = d.challenges[body.id];
    if (!c || !c.players[body.nameKey]) return { status: 404, error: "challenge_not_found" };
    if (c.status !== "open") return { status: 409, error: "challenge_closed" };
    if (this.now() > c.expiresAt) return { status: 409, error: "challenge_expired" };
    const me = c.players[body.nameKey];
    if (me.score != null) return { status: 409, error: "already_played" };
    /* အမှတ်ကို server က အဖြေများမှ ပြန်တွက်သည် (client ပို့သော score မယူပါ) */
    const byId = {};
    QUESTIONS.forEach(q => { byId[q.id] = q; });
    const ansById = {};
    (body.answers || []).forEach(a => { if (a && a.id != null) ansById[a.id] = a; });
    let score = 0, correct = 0;
    c.questionIds.forEach(qid => {
      const q = byId[qid], a = ansById[qid];
      if (!q || !a || a.choice == null) return;
      if (String(a.choice) === String(q.correct)) {
        correct++;
        const base = q.difficulty === "easy" ? 20 : q.difficulty === "hard" ? 10 : 15;
        const tl = Math.max(0, Math.min(base, Number(a.timeLeft) || 0));
        score += 100 + Math.round(tl) * 10;
      }
    });
    me.score = score; me.correct = correct; me.playedAt = this.now();
    const oppKey = Object.keys(c.players).find(k => k !== body.nameKey);
    const opp = c.players[oppKey];
    let settled = false, reward = 0, rewardFor = null;
    if (opp.score != null) {
      settled = true;
      c.status = "settled";
      c.winnerKey = me.score > opp.score ? body.nameKey
                  : opp.score > me.score ? oppKey : null;
      /* အနိုင်ရသူ ◉၂၀၀ · သရေ တစ်ယောက် ◉၅၀ စီ (server ledger) */
      const credits = c.winnerKey
        ? [{ key: c.winnerKey, amount: c.reward }]
        : [{ key: body.nameKey, amount: 50 }, { key: oppKey, amount: 50 }];
      if (this.callAccount) {
        for (const cr of credits) {
          await this.callAccount(cr.key, "int-credit",
            { amount: cr.amount, why: "challenge", ref: "challenge:" + c.id + ":" + cr.key });
          if (cr.key === body.nameKey) { reward = cr.amount; rewardFor = cr.key; }
        }
        await this.callAccount(body.nameKey, "int-tally",
          { oppKey, result: c.winnerKey === body.nameKey ? "win" : c.winnerKey ? "lose" : "draw" });
        await this.callAccount(oppKey, "int-tally",
          { oppKey: body.nameKey, result: c.winnerKey === oppKey ? "win" : c.winnerKey ? "lose" : "draw" });
      }
    }
    await this._dirSave(d);
    if (settled && this.callAccount) { try { await this.callAccount(oppKey, "int-push-notify", {
      title: "စိန်ခေါ်မှု ရလဒ်",
      body: "စိန်ခေါ်မှု ရလဒ် ထွက်ပါပြီ — ဝင်ကြည့်ပါ",
      url: "./#friends", tag: "challenge-result" }); } catch (e) {} }
    return { status: 200, challenge: this._challengeView(c, body.nameKey),
             settled, reward, rewardFor };
  }
  async dirChallengeDecline(body) {
    const d = await this._dirLoad();
    const c = d.challenges[body.id];
    if (!c || !c.players[body.nameKey]) return { status: 404, error: "challenge_not_found" };
    if (c.status !== "open") return { status: 409, error: "challenge_closed" };
    if (c.players[body.nameKey].score != null) return { status: 409, error: "already_played" };
    c.status = body.nameKey === c.fromKey ? "cancelled" : "declined";
    await this._dirSave(d);
    return { status: 200, ok: true, challenge: this._challengeView(c, body.nameKey) };
  }
  async dirChallengesFor(body) {
    const d = await this._dirLoad();
    const mine = Object.values(d.challenges)
      .filter(c => c.players[body.nameKey])
      .sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
    if (body.markSeen) {
      let changed = false;
      mine.forEach(c => {
        if (c.status === "settled" && !c.seenBy.includes(body.nameKey)) {
          c.seenBy.push(body.nameKey); changed = true;
        }
      });
      if (changed) await this._dirSave(d);
    }
    return { status: 200, challenges: mine.map(c => this._challengeView(c, body.nameKey)) };
  }
  async dirNotifications(body) {
    const d = await this._dirLoad();
    const now = this.now();
    let awaiting = 0, unseen = 0;
    Object.values(d.challenges).forEach(c => {
      if (!c.players[body.nameKey]) return;
      if (c.status === "open" && now <= c.expiresAt &&
          c.players[body.nameKey].score == null) awaiting++;
      if (c.status === "settled" && !c.seenBy.includes(body.nameKey)) unseen++;
    });
    return { status: 200, awaiting, unseen };
  }
  async dirInviteCreate(body) {
    const d = await this._dirLoad();
    const now = this.now();
    Object.keys(d.invites).forEach(k => { if (d.invites[k].expiresAt < now) delete d.invites[k]; });
    let code = this._genId("LV-");
    while (d.invites[code]) code = this._genId("LV-");
    d.invites[code] = { hostKey: body.hostKey, hostName: body.hostName,
                        createdAt: now, expiresAt: now + 2 * 3600 * 1000 };
    await this._dirSave(d);
    return { status: 200, code, expiresAt: d.invites[code].expiresAt };
  }
  async dirInviteRedeem(body) {
    const d = await this._dirLoad();
    const inv = d.invites[body.code];
    if (!inv || inv.expiresAt < this.now())
      return { status: 404, error: "invite_expired" };
    const hostEntry = d.index[inv.hostKey] || {};
    return { status: 200, hostName: inv.hostName,
             hostCharacter: hostEntry.character || "taikpon",
             hostAvatarVersion: hostEntry.avatarVersion || 0,
             hostAvatarUrl: avatarUrl(inv.hostName, hostEntry.avatarVersion || 0) };
  }

  /* ---------- v30 tournament (directory DO) ---------- */
  _tourPrune(d, today) {
    const cutoff = tourAddDays(today, -TOUR_CFG.keepDays);
    Object.keys(d.tournament.days).forEach(k => {
      if (k < cutoff) delete d.tournament.days[k];
    });
  }
  _tourDay(d, date, create) {
    let day = d.tournament.days[date];
    if (!day && create) {
      day = { date, questionIds: tourQuestionIds(date), attempts: {} };
      d.tournament.days[date] = day;
    }
    if (day && (!day.attempts || typeof day.attempts !== "object")) day.attempts = {};
    return day || null;
  }
  _tourQ(qid) { return QUESTIONS.find(q => q.id === qid) || null; }
  /* identity shown on boards: freshest directory index wins (photo
     changes show up), attempt snapshot is the fallback */
  _tourRow(d, key, att, extra) {
    const e = d.index[key] || {};
    const v = e.avatarVersion != null ? e.avatarVersion : (att.avatarVersion || 0);
    return { name: e.name || att.name, character: e.character || att.character || "taikpon",
             avatarVersion: v, avatarUrl: avatarUrl(e.name || att.name, v),
             score: att.score, correct: att.correct, ...extra };
  }
  _tourDailyBoard(d, date, meKey) {
    const day = this._tourDay(d, date, false);
    const finished = day ? Object.entries(day.attempts)
      .filter(([, a]) => a.finishedAt) : [];
    const sorted = finished.sort((x, y) =>
      y[1].score - x[1].score || y[1].correct - x[1].correct ||
      x[1].finishedAt - y[1].finishedAt || String(x[1].name).localeCompare(String(y[1].name)));
    const rows = sorted.slice(0, TOUR_CFG.boardTop).map(([key, a], i) =>
      ({ rank: i + 1, ...this._tourRow(d, key, a, { me: key === meKey }) }));
    let me = null;
    if (meKey) {
      const i = sorted.findIndex(([key]) => key === meKey);
      if (i >= 0) me = { rank: i + 1, ...this._tourRow(d, meKey, sorted[i][1], { me: true }) };
    }
    return { rows, participants: sorted.length, me };
  }
  _tourWeeklyBoard(d, date, meKey) {
    const ws = tourWeekStart(date), we = tourAddDays(ws, 6);
    const agg = {};
    for (let i = 0; i < 7; i++) {
      const day = this._tourDay(d, tourAddDays(ws, i), false);
      if (!day) continue;
      Object.entries(day.attempts).forEach(([key, a]) => {
        if (!a.finishedAt) return;
        const cur = agg[key] || (agg[key] =
          { name: a.name, character: a.character, avatarVersion: a.avatarVersion,
            score: 0, correct: 0, days: 0, myDays: {} });
        cur.score += a.score; cur.correct += a.correct; cur.days++;
        cur.myDays[tourAddDays(ws, i)] = a.score;
        cur.name = a.name; cur.character = a.character;
        cur.avatarVersion = a.avatarVersion;
      });
    }
    const sorted = Object.entries(agg).sort((x, y) =>
      y[1].score - x[1].score || y[1].correct - x[1].correct ||
      y[1].days - x[1].days || String(x[1].name).localeCompare(String(y[1].name)));
    const rows = sorted.slice(0, TOUR_CFG.boardTop).map(([key, a], i) =>
      ({ rank: i + 1, ...this._tourRow(d, key, a, { me: key === meKey, days: a.days }) }));
    let me = null;
    if (meKey && agg[meKey]) {
      const i = sorted.findIndex(([key]) => key === meKey);
      me = { rank: i + 1, ...this._tourRow(d, meKey, agg[meKey],
             { me: true, days: agg[meKey].days, myDays: agg[meKey].myDays }) };
    }
    return { weekStart: ws, weekEnd: we, rows, participants: sorted.length, me };
  }
  /* v30 season board: calendar-month (Yangon) sum of daily tournament
     scores — real server rows, same identity/photo handling */
  _tourSeasonBoard(d, date, meKey) {
    const month = date.slice(0, 7);
    const agg = {};
    Object.keys(d.tournament.days).filter(k => k.slice(0, 7) === month).sort()
      .forEach(dayKey => {
        const day = d.tournament.days[dayKey];
        if (!day || !day.attempts) return;
        Object.entries(day.attempts).forEach(([key, a]) => {
          if (!a.finishedAt) return;
          const cur = agg[key] || (agg[key] =
            { name: a.name, character: a.character, avatarVersion: a.avatarVersion,
              score: 0, correct: 0, days: 0 });
          cur.score += a.score; cur.correct += a.correct; cur.days++;
          cur.name = a.name; cur.character = a.character; cur.avatarVersion = a.avatarVersion;
        });
      });
    const sorted = Object.entries(agg).sort((x, y) =>
      y[1].score - x[1].score || y[1].correct - x[1].correct ||
      y[1].days - x[1].days || String(x[1].name).localeCompare(String(y[1].name)));
    const rows = sorted.slice(0, TOUR_CFG.boardTop).map(([key, a], i) =>
      ({ rank: i + 1, ...this._tourRow(d, key, a, { me: key === meKey, days: a.days }) }));
    let me = null;
    if (meKey && agg[meKey]) {
      const i = sorted.findIndex(([key]) => key === meKey);
      me = { rank: i + 1, ...this._tourRow(d, meKey, agg[meKey],
             { me: true, days: agg[meKey].days }) };
    }
    return { month, rows, participants: sorted.length, me };
  }
  _tourAttemptView(att) {
    if (!att) return { status: "not_started", idx: 0, total: TOUR_CFG.questions,
                        score: 0, correct: 0, prize: 0 };
    return { status: att.finishedAt ? "done" : "in_progress",
             idx: att.idx, total: TOUR_CFG.questions,
             score: att.score, correct: att.correct,
             prize: att.prize || 0, prizeCredited: !!att.prizeCredited,
             startedAt: att.startedAt, finishedAt: att.finishedAt || null };
  }
  /* question payload NEVER carries the correct answer or explanation */
  _tourQuestionPayload(date, key, att) {
    const qid = (att.questionIds || [])[att.idx];
    const q = this._tourQ(qid);
    if (!q) return null;
    const limit = tourTimeLimitSec(q);
    const elapsed = att.qStartedAt ? this.now() - att.qStartedAt : 0;
    return { idx: att.idx, total: TOUR_CFG.questions, id: q.id,
             category: q.category, difficulty: q.difficulty, q: q.q,
             choices: tourChoiceOrder(date, key, q),
             timeLimitSec: limit,
             remainingMs: Math.max(0, limit * 1000 - elapsed),
             scoreSoFar: att.score, correctSoFar: att.correct };
  }
  _tourReveal(date, key, att, rec) {
    const q = this._tourQ(rec.qid);
    return { idx: rec.idx, total: TOUR_CFG.questions, id: rec.qid,
             category: q ? q.category : "", difficulty: q ? q.difficulty : "",
             q: q ? q.q : "",
             choices: q ? tourChoiceOrder(date, key, q) : [],
             yourChoice: rec.choice, correctChoice: q ? q.correct : "",
             explanation: q ? q.explanation : "",
             wasCorrect: rec.correct, timedOut: rec.timedOut,
             points: rec.points, scoreSoFar: att.score, correctSoFar: att.correct };
  }
  /* record one answer (choice text, or null = timeout/give up).
     Caller saves. Returns the reveal record. */
  _tourRecordAnswer(date, key, att, choice) {
    const qid = att.questionIds[att.idx];
    const q = this._tourQ(qid);
    const limit = tourTimeLimitSec(q);
    const elapsedMs = att.qStartedAt ? Math.max(0, this.now() - att.qStartedAt) : 0;
    const timedOut = choice == null || elapsedMs > limit * 1000 + TOUR_CFG.graceMs;
    const correct = !timedOut && q && String(choice) === String(q.correct);
    /* existing quiz scoring: 100 + speed bonus (time left x 10) */
    const timeLeftSec = Math.max(0, Math.min(limit, limit - elapsedMs / 1000));
    const points = correct ? 100 + Math.round(timeLeftSec) * 10 : 0;
    const rec = { idx: att.idx, qid, choice: timedOut ? null : choice,
                  correct: !!correct, timedOut, points, elapsedMs, at: this.now() };
    att.answers.push(rec);
    att.score += points;
    if (correct) att.correct++;
    att.idx++;
    att.qStartedAt = null; /* next clock starts only when issued */
    if (att.idx >= TOUR_CFG.questions && !att.finishedAt) {
      att.finishedAt = this.now();
      att.prize = att.correct * TOUR_CFG.prizePerCorrect;
    }
    return rec;
  }
  /* credit the completion prize exactly once (idempotent ref);
     safe to call again on board/start to heal a failed credit */
  async _tourCreditPrize(d, date, key, att) {
    if (!att || !att.finishedAt || att.prizeCredited) return;
    if (!att.prize) { att.prizeCredited = true; return; }
    if (!this.callAccount) return;
    try {
      const r = await this.callAccount(key, "int-credit",
        { amount: att.prize, why: "tournament", ref: "tour:" + date + ":" + key });
      if (r && r.status === 200) att.prizeCredited = true;
    } catch (e) { /* stays pending; next board/start retries */ }
  }
  _tourResult(d, date, key, att) {
    const daily = this._tourDailyBoard(d, date, key);
    const weekly = this._tourWeeklyBoard(d, date, key);
    return { date, score: att.score, correct: att.correct,
             total: TOUR_CFG.questions, prize: att.prize || 0,
             prizeCredited: !!att.prizeCredited,
             rank: daily.me ? daily.me.rank : null,
             participants: daily.participants,
             weeklyRank: weekly.me ? weekly.me.rank : null,
             weeklyScore: weekly.me ? weekly.me.score : null,
             weeklyParticipants: weekly.participants };
  }
  async dirTournamentBoard(body) {
    const d = await this._dirLoad();
    const date = yangonDateStr(this.now());
    this._tourPrune(d, date);
    const me = body && body.me;
    const meKey = me && me.nameKey ? me.nameKey : null;
    let attempt = this._tourAttemptView(null);
    if (meKey) {
      const day = this._tourDay(d, date, false);
      const att = day && day.attempts[meKey];
      if (att) {
        await this._tourCreditPrize(d, date, meKey, att);
        attempt = this._tourAttemptView(att);
      }
    }
    await this._dirSave(d);
    return { status: 200, date, serverNow: this.now(),
             guest: !meKey, attempt,
             daily: this._tourDailyBoard(d, date, meKey),
             weekly: this._tourWeeklyBoard(d, date, meKey),
             season: this._tourSeasonBoard(d, date, meKey),
             prizePerCorrect: TOUR_CFG.prizePerCorrect,
             maxPrize: TOUR_CFG.questions * TOUR_CFG.prizePerCorrect };
  }
  async dirTournamentStart(body) {
    const me = body && body.me;
    if (!me || !me.nameKey) return { status: 401, error: "account_required" };
    const d = await this._dirLoad();
    const date = yangonDateStr(this.now());
    this._tourPrune(d, date);
    const day = this._tourDay(d, date, true);
    let att = day.attempts[me.nameKey];
    if (!att) {
      att = { name: me.name, character: me.character || "taikpon",
              avatarVersion: me.avatarVersion || 0,
              questionIds: day.questionIds.slice(), idx: 0, score: 0,
              correct: 0, answers: [], startedAt: this.now(),
              qStartedAt: null, finishedAt: null, prize: 0,
              prizeCredited: false };
      day.attempts[me.nameKey] = att;
    } else {
      att.name = me.name; att.character = me.character || att.character;
      att.avatarVersion = me.avatarVersion || 0;
    }
    let reveal = null;
    /* resume with an expired current question: it times out (the
       clock never paused), reveal is returned and the NEXT question
       is not issued yet, so reading time costs nothing */
    if (!att.finishedAt && att.qStartedAt) {
      const q = this._tourQ(att.questionIds[att.idx]);
      const limit = tourTimeLimitSec(q);
      if (this.now() - att.qStartedAt > limit * 1000 + TOUR_CFG.graceMs) {
        const rec = this._tourRecordAnswer(date, me.nameKey, att, null);
        reveal = this._tourReveal(date, me.nameKey, att, rec);
      }
    }
    let question = null;
    if (!att.finishedAt && !reveal) {
      if (!att.qStartedAt) att.qStartedAt = this.now();
      question = this._tourQuestionPayload(date, me.nameKey, att);
    }
    if (att.finishedAt) await this._tourCreditPrize(d, date, me.nameKey, att);
    await this._dirSave(d);
    return { status: 200, date, serverNow: this.now(),
             attempt: this._tourAttemptView(att),
             question, reveal, done: !!att.finishedAt,
             result: att.finishedAt ? this._tourResult(d, date, me.nameKey, att) : null };
  }
  async dirTournamentAnswer(body) {
    const me = body && body.me;
    if (!me || !me.nameKey) return { status: 401, error: "account_required" };
    const d = await this._dirLoad();
    const date = yangonDateStr(this.now());
    const day = this._tourDay(d, date, false);
    const att = day && day.attempts[me.nameKey];
    if (!att) return { status: 409, error: "not_started" };
    if (att.finishedAt) {
      await this._tourCreditPrize(d, date, me.nameKey, att);
      await this._dirSave(d);
      return { status: 200, date, attempt: this._tourAttemptView(att),
               reveal: null, done: true, alreadyDone: true,
               result: this._tourResult(d, date, me.nameKey, att) };
    }
    if (Number(body.idx) !== att.idx)
      return { status: 409, error: "stale_question",
               attempt: this._tourAttemptView(att) };
    if (!att.qStartedAt) return { status: 409, error: "not_issued",
               attempt: this._tourAttemptView(att) };
    att.name = me.name; att.character = me.character || att.character;
    att.avatarVersion = me.avatarVersion || 0;
    let choice = (body && typeof body.choice === "string") ? body.choice : null;
    if (choice != null) {
      const q = this._tourQ(att.questionIds[att.idx]);
      const valid = q && [q.correct, ...(q.wrong || [])].map(String).includes(String(choice));
      if (!valid) return { status: 400, error: "bad_choice" };
    }
    const rec = this._tourRecordAnswer(date, me.nameKey, att, choice);
    const reveal = this._tourReveal(date, me.nameKey, att, rec);
    if (att.finishedAt) await this._tourCreditPrize(d, date, me.nameKey, att);
    await this._dirSave(d);
    return { status: 200, date, serverNow: this.now(),
             attempt: this._tourAttemptView(att), reveal,
             done: !!att.finishedAt,
             result: att.finishedAt ? this._tourResult(d, date, me.nameKey, att) : null };
  }


  /* ---------- v30 room registry + push config (directory DO) ---------- */
  async dirRoomCreate(body) {
    const d = await this._dirLoad();
    const now = this.now();
    /* v31: unauthenticated room-create flood cap (120/hour global) */
    if (!Array.isArray(d.roomCreateLog)) d.roomCreateLog = [];
    d.roomCreateLog = d.roomCreateLog.filter(at => at > now - 3600 * 1000);
    if (d.roomCreateLog.length >= 120)
      return { status: 429, error: "room_create_rate_limit" };
    d.roomCreateLog.push(now);
    Object.keys(d.rooms).forEach(k => { if (d.rooms[k].expiresAt < now) delete d.rooms[k]; });
    if (Object.keys(d.rooms).length >= 500)
      return { status: 429, error: "rooms_full" };
    let code = this._genId("").slice(0, 6);
    let tries = 0;
    while (d.rooms[code] && tries++ < 50) code = this._genId("").slice(0, 6);
    if (d.rooms[code]) return { status: 503, error: "code_unavailable" };
    d.rooms[code] = { code, mode: body && body.mode === "duel" ? "duel" : "survival",
      bots: !(body && body.bots === false), hostKey: (body && body.hostKey) || null,
      createdAt: now, expiresAt: now + 6 * 3600 * 1000 };
    await this._dirSave(d);
    return { status: 200, code, mode: d.rooms[code].mode,
             bots: d.rooms[code].bots, expiresAt: d.rooms[code].expiresAt };
  }
  async dirRoomLookup(body) {
    const d = await this._dirLoad();
    const code = String(body && body.code || "").toUpperCase().trim();
    const room = d.rooms[code];
    if (!room || room.expiresAt < this.now()) {
      if (room) { delete d.rooms[code]; await this._dirSave(d); }
      return { status: 404, error: "room_not_found" };
    }
    return { status: 200, code, mode: room.mode, bots: room.bots,
             expiresAt: room.expiresAt };
  }
  async dirPushConfig(body) {
    const d = await this._dirLoad();
    if (!d.vapid || !d.vapid.publicKey || !d.vapid.privateJwk) {
      d.vapid = await vapidKeypair();
      await this._dirSave(d);
    }
    /* private JWK only for internal DO-to-DO callers */
    if (body && body.withPrivate)
      return { status: 200, vapid: d.vapid, publicKey: d.vapid.publicKey };
    return { status: 200, publicKey: d.vapid.publicKey };
  }

  /* ---------- v28 avatar reports (directory DO) ---------- */
  async dirAvatarReport(body) {
    const d = await this._dirLoad();
    const key = body.targetKey;
    const cur = d.avatarReports[key];
    const entry = (cur && cur.version === body.version) ? cur : {
      targetKey: key, name: body.targetName, version: body.version,
      count: 0, reporters: [], reasons: [], firstAt: this.now(), lastAt: this.now()
    };
    if (!entry.reporters.includes(body.reporterKey)) {
      entry.reporters.push(body.reporterKey);
      entry.count = entry.reporters.length;
      if (body.reason) entry.reasons.push(
        { by: body.reporterName, reason: body.reason, at: this.now() });
      entry.reasons = entry.reasons.slice(-20);
    }
    entry.name = body.targetName;
    entry.lastAt = this.now();
    d.avatarReports[key] = entry;
    await this._dirSave(d);
    return { status: 200, ok: true, count: entry.count };
  }
  async dirAvatarClearReports(body) {
    const d = await this._dirLoad();
    if (d.avatarReports[body.nameKey]) {
      delete d.avatarReports[body.nameKey];
      await this._dirSave(d);
    }
    return { status: 200, ok: true };
  }
  async adminAvatarReports(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const reports = Object.values(d.avatarReports)
      .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
      .slice(0, 100)
      .map(r => ({ name: r.name, version: r.version, count: r.count,
        avatarUrl: avatarUrl(r.name, r.version),
        reporters: r.reporters.map(k => (d.index[k] || {}).name || k).slice(0, 10),
        reasons: r.reasons || [], firstAt: r.firstAt, lastAt: r.lastAt }));
    return { status: 200, reports };
  }
  async adminAvatarRemove(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    if (!targetKey) return { status: 400, error: "bad_target" };
    if (!this.callAccount) return { status: 501, error: "friends_not_deployed" };
    const r = await this.callAccount(targetKey, "int-avatar-remove-admin", {});
    if (!r || r.status !== 200) return r || { status: 502, error: "remove_failed" };
    delete d.avatarReports[targetKey];
    if (d.index[targetKey]) d.index[targetKey].avatarVersion = 0;
    this._audit(d, "avatar-removed", { target: r.name || targetKey });
    await this._dirSave(d);
    return { status: 200, ok: true, hadAvatar: !!r.hadAvatar, name: r.name };
  }

  /* ---------- v31 launch: client error log (directory DO) ----------
     No PII: message/source/line/version/UA-family only, truncated,
     deduped with a counter, capped at 100 entries, global rate cap
     so a broken client cannot burn free-plan quota. */
  async dirClientError(body) {
    const d = await this._dirLoad();
    const now = this.now();
    const hourAgo = now - 3600 * 1000;
    const recent = d.clientErrors.reduce((n, e) =>
      n + (e.lastAt > hourAgo ? Math.min(e.count, 20) : 0), 0);
    if (recent >= 240) return { status: 429, error: "error_rate_limit" };
    const clean = (v, n) => String(v == null ? "" : v)
      .replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, n);
    const msg = clean(body && body.message, 220) || "unknown";
    const src = clean(body && body.source, 120);
    const line = Math.max(0, Math.min(99999, parseInt(body && body.line, 10) || 0));
    const ver = clean(body && body.version, 16);
    const ua = clean(body && body.ua, 60);
    const key = msg + "|" + src + "|" + line;
    let entry = d.clientErrors.find(e => e.key === key);
    if (entry) { entry.count++; entry.lastAt = now; entry.version = ver; }
    else {
      entry = { key, message: msg, source: src, line, version: ver, ua,
        count: 1, firstAt: now, lastAt: now };
      d.clientErrors.push(entry);
    }
    d.clientErrors.sort((a, b) => b.lastAt - a.lastAt);
    d.clientErrors = d.clientErrors.slice(0, 100);
    await this._dirSave(d);
    return { status: 200, ok: true };
  }
  async adminErrors(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    return { status: 200, errors: d.clientErrors.map(e => ({
      message: e.message, source: e.source, line: e.line,
      version: e.version, ua: e.ua, count: e.count,
      firstAt: e.firstAt, lastAt: e.lastAt })) };
  }
  /* v31 launch: admin-only backup export of directory-held data
     (index/orders/reports/tournament/rooms/audit). Secrets and live
     sessions are stripped; per-account records stay in their own DOs
     (see worker/README.md backup/restore section). */
  async adminExport(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    this._audit(d, "backup-export", {});
    await this._dirSave(d);
    return { status: 200, exportedAt: this.now(), backup: {
      index: d.index, challenges: d.challenges, invites: d.invites,
      orders: d.orders, reportsByUser: d.reportsByUser,
      avatarReports: d.avatarReports, chatReports: d.chatReports,
      questionReview: d.questionReview, analytics: d.analytics,
      tournament: d.tournament,
      rooms: d.rooms, audit: d.audit.slice(-200),
      clientErrors: d.clientErrors } };
  }

  /* ---------- v36 directory: account purge / chat reports /
     question review / analytics ---------- */
  async dirAccountPurge(body) {
    const d = await this._dirLoad();
    const key = body && body.nameKey;
    if (!key) return { status: 400, error: "bad_target" };
    delete d.index[key];
    delete d.reportsByUser[key];
    delete d.avatarReports[key];
    Object.keys(d.challenges).forEach(id => {
      if (d.challenges[id].players && d.challenges[id].players[key])
        delete d.challenges[id];
    });
    Object.keys(d.invites).forEach(code => {
      if (d.invites[code].hostKey === key) delete d.invites[code];
    });
    Object.keys(d.orders).forEach(code => {
      if (d.orders[code].nameKey === key) delete d.orders[code];
    });
    Object.keys(d.rooms).forEach(code => {
      if (d.rooms[code].hostKey === key) delete d.rooms[code];
    });
    /* chat reports: drop reports about the user and by the user */
    Object.keys(d.chatReports).forEach(id => {
      const r = d.chatReports[id];
      if (r.targetKey === key) { delete d.chatReports[id]; return; }
      r.reporters = (r.reporters || []).filter(k => k !== key);
      r.reasons = (r.reasons || []).filter(x => x.byKey !== key);
      r.count = r.reporters.length;
      if (!r.count) delete d.chatReports[id];
    });
    /* avatar report reasons naming the user as reporter */
    Object.values(d.avatarReports).forEach(r => {
      r.reporters = (r.reporters || []).filter(k => k !== key);
      r.count = r.reporters.length;
    });
    /* tournament attempts (boards rebuild from attempts) */
    Object.values(d.tournament.days).forEach(day => {
      if (day.attempts) delete day.attempts[key];
    });
    this._audit(d, "account-deleted", {});
    await this._dirSave(d);
    return { status: 200, ok: true };
  }
  async dirChatReport(body) {
    const d = await this._dirLoad();
    const now = this.now();
    /* rate cap: one reporter, 20 chat reports / hour */
    const hourAgo = now - 3600 * 1000;
    let mine = 0;
    Object.values(d.chatReports).forEach(r => {
      (r.reasons || []).forEach(x => {
        if (x.byKey === body.reporterKey && x.at > hourAgo) mine++;
      });
    });
    if (mine >= 20) return { status: 429, error: "report_rate_limit" };
    const text = String(body.text || "").slice(0, 200);
    const id = body.targetKey + "|" + text.toLowerCase().slice(0, 80);
    let entry = d.chatReports[id];
    if (!entry) {
      entry = { id, targetKey: body.targetKey, name: body.targetName,
        text, count: 0, reporters: [], reasons: [],
        firstAt: now, lastAt: now, status: "open" };
      d.chatReports[id] = entry;
    }
    if (!entry.reporters.includes(body.reporterKey)) {
      entry.reporters.push(body.reporterKey);
      entry.count = entry.reporters.length;
      entry.reasons.push({ by: body.reporterName, byKey: body.reporterKey,
        reason: body.reason || "", at: now });
      entry.reasons = entry.reasons.slice(-20);
    }
    entry.name = body.targetName || entry.name;
    entry.lastAt = now;
    if (entry.status === "dismissed") entry.status = "open";
    /* bound storage: keep newest 200 report groups */
    const ids = Object.keys(d.chatReports);
    if (ids.length > 200) {
      ids.sort((a, b) => d.chatReports[a].lastAt - d.chatReports[b].lastAt)
        .slice(0, ids.length - 200).forEach(k => delete d.chatReports[k]);
    }
    await this._dirSave(d);
    return { status: 200, ok: true, count: entry.count };
  }
  async adminChatReports(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const reports = Object.values(d.chatReports)
      .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
      .slice(0, 100)
      .map(r => ({ id: r.id, name: r.name, text: r.text, count: r.count,
        status: r.status || "open",
        reporters: r.reporters.map(k => (d.index[k] || {}).name || k).slice(0, 10),
        reasons: (r.reasons || []).map(x => ({ by: x.by, reason: x.reason, at: x.at })),
        firstAt: r.firstAt, lastAt: r.lastAt }));
    return { status: 200, reports,
      openCount: reports.filter(r => r.status === "open").length };
  }
  async adminChatReportReview(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const entry = d.chatReports[String(body && body.id || "")];
    if (!entry) return { status: 404, error: "report_not_found" };
    const action = body && body.action;
    if (action === "dismiss") entry.status = "dismissed";
    else if (action === "reviewed") entry.status = "reviewed";
    else if (action === "reopen") entry.status = "open";
    else return { status: 400, error: "bad_action" };
    this._audit(d, "chat-report-" + entry.status, { target: entry.name });
    await this._dirSave(d);
    return { status: 200, ok: true, reviewStatus: entry.status };
  }
  /* question report review: exclude = hide from solo/challenge pools
     client-side via the public excluded list; fixed = reviewed OK.
     Marks are keyed by question id and survive report counts. */
  async adminQuestionReview(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const id = Math.floor(Number(body && body.id) || 0);
    if (!id || !QUESTIONS.some(q => q.id === id))
      return { status: 404, error: "question_not_found" };
    const action = body && body.action;
    if (action === "exclude" || action === "fixed")
      d.questionReview[id] = { status: action, at: this.now() };
    else if (action === "clear") delete d.questionReview[id];
    else return { status: 400, error: "bad_action" };
    this._audit(d, "question-" + action, { target: "#" + id });
    await this._dirSave(d);
    return { status: 200, ok: true, id, reviewStatus: action };
  }
  async dirQuestionExcluded() {
    const d = await this._dirLoad();
    const excluded = Object.entries(d.questionReview)
      .filter(([, v]) => v.status === "exclude").map(([k]) => Number(k));
    return { status: 200, excluded };
  }
  /* PII-free analytics: aggregate counters per Yangon day only.
     Event + mode are allowlisted; no name, no device id, no IP is
     stored. Global hourly cap bounds free-plan abuse. */
  async dirAnalytics(body) {
    const EVENTS = ["game_start", "game_finish", "drop_off", "error"];
    const MODES = ["solo", "live", "duel", "private", "tour", "challenge", "app"];
    const event = body && body.event, mode = body && body.mode;
    if (!EVENTS.includes(event) || !MODES.includes(mode))
      return { status: 400, error: "bad_event" };
    const d = await this._dirLoad();
    const today = yangonDateStr(this.now());
    const day = d.analytics.days[today] ||
      (d.analytics.days[today] = { total: 0, events: {} });
    if (day.total >= 20000) return { status: 429, error: "analytics_rate_limit" };
    const key = event + ":" + mode;
    day.events[key] = (day.events[key] || 0) + 1;
    day.total++;
    const days = Object.keys(d.analytics.days).sort();
    if (days.length > 62)
      days.slice(0, days.length - 62).forEach(k => delete d.analytics.days[k]);
    await this._dirSave(d);
    return { status: 200, ok: true };
  }
  async adminAnalytics(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const days = Object.entries(d.analytics.days)
      .sort((a, b) => b[0].localeCompare(a[0])).slice(0, 31)
      .map(([date, v]) => ({ date, total: v.total, events: v.events }));
    return { status: 200, days };
  }

  /* ---------- Step 4: orders (directory DO) ---------- */
  _orderView(o) {
    return { code: o.code, packId: o.packId, coins: o.coins, priceKyat: o.priceKyat,
      method: o.method, status: o.status, name: o.name,
      slipRef: o.slipRef || null, senderName: o.senderName || null,
      duplicateSlip: !!o.duplicateSlip, rejectReason: o.rejectReason || null,
      createdAt: o.createdAt, slipAt: o.slipAt || null, decidedAt: o.decidedAt || null };
  }
  async dirOrderCreate(body) {
    const pack = PAY_PACKS.find(p => p.id === body.packId);
    if (!pack) return { status: 400, error: "bad_pack" };
    if (!PAY_METHODS.includes(body.method)) return { status: 400, error: "bad_method" };
    const d = await this._dirLoad();
    const now = this.now();
    const mine = Object.values(d.orders).filter(o => o.nameKey === body.nameKey);
    const active = mine.filter(o => o.status === "awaiting_payment" || o.status === "pending");
    if (active.length >= 3) return { status: 429, error: "too_many_open_orders" };
    if (mine.filter(o => o.createdAt > now - 3600 * 1000).length >= 10)
      return { status: 429, error: "order_rate_limit" };
    let code = this._genId("SQ-");
    while (d.orders[code]) code = this._genId("SQ-");
    const o = { code, nameKey: body.nameKey, name: body.name,
      packId: pack.id, coins: pack.coins, priceKyat: pack.priceKyat,
      method: body.method, status: "awaiting_payment",
      slipRef: null, senderName: null, duplicateSlip: false,
      rejectReason: null, createdAt: now, slipAt: null, decidedAt: null };
    d.orders[code] = o;
    /* အဟောင်း decided order များ ၉၀ ရက်ကျော် ရှင်းသည် */
    Object.keys(d.orders).forEach(k => {
      const x = d.orders[k];
      if (x.decidedAt && now - x.decidedAt > 90 * 24 * 3600 * 1000) delete d.orders[k];
    });
    await this._dirSave(d);
    return { status: 200, order: this._orderView(o) };
  }
  async dirOrderSlip(body) {
    const d = await this._dirLoad();
    const o = d.orders[body.code];
    if (!o || o.nameKey !== body.nameKey) return { status: 404, error: "order_not_found" };
    if (o.status !== "awaiting_payment") return { status: 409, error: "order_closed" };
    const slipRef = normalizePin(body.slipRef).replace(/[^A-Za-z0-9-]/g, "").toUpperCase();
    const senderName = String(body.senderName || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (slipRef.length < 4 || slipRef.length > 24) return { status: 400, error: "bad_slip_ref" };
    if (senderName.length < 2) return { status: 400, error: "bad_sender_name" };
    /* slip နံပါတ်တူ အခြား order ရှိရင် admin စစ်ရန် အမှတ်အသားပြသည် */
    o.duplicateSlip = Object.values(d.orders).some(x =>
      x.code !== o.code && x.method === o.method && x.slipRef === slipRef &&
      x.status !== "rejected" && x.status !== "cancelled");
    o.slipRef = slipRef; o.senderName = senderName;
    o.status = "pending"; o.slipAt = this.now();
    await this._dirSave(d);
    return { status: 200, order: this._orderView(o) };
  }
  async dirOrderCancel(body) {
    const d = await this._dirLoad();
    const o = d.orders[body.code];
    if (!o || o.nameKey !== body.nameKey) return { status: 404, error: "order_not_found" };
    if (o.status !== "awaiting_payment") return { status: 409, error: "order_closed" };
    o.status = "cancelled"; o.decidedAt = this.now();
    await this._dirSave(d);
    return { status: 200, order: this._orderView(o) };
  }
  async dirOrdersFor(body) {
    const d = await this._dirLoad();
    const mine = Object.values(d.orders)
      .filter(o => o.nameKey === body.nameKey)
      .sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
    return { status: 200, orders: mine.map(o => this._orderView(o)) };
  }

  /* ---------- Step 4: admin (directory DO, /admin/* route) ---------- */
  async _adminKeyOk(d, key) {
    if (typeof key !== "string" || key.length < 8 || key.length > 200) return false;
    if (d.admin.keyHash) return this._checkSecret(key, d.admin.keyHash);
    if (this.adminKeyHash) return timingSafeEqual(await sha256(key), this.adminKeyHash.toLowerCase());
    return false;
  }
  _adminConfigured(d) { return !!(d.admin.keyHash || this.adminKeyHash); }
  async _adminAuth(d, token) {
    if (typeof token !== "string" || token.length < 32) return false;
    const h = await sha256(token);
    const now = this.now();
    return d.admin.sessions.some(s => s.exp > now && timingSafeEqual(s.hash, h));
  }
  async adminLogin(body) {
    const d = await this._dirLoad();
    if (!this._adminConfigured(d)) return { status: 503, error: "admin_not_configured" };
    const now = this.now();
    if (d.admin.lockUntil > now)
      return { status: 429, error: "locked", retryAfterMs: d.admin.lockUntil - now };
    if (!(await this._adminKeyOk(d, body && body.key))) {
      d.admin.fails = (d.admin.fails || 0) + 1;
      if (d.admin.fails >= 5) { d.admin.lockUntil = now + 15 * 60 * 1000; d.admin.fails = 0; }
      this._audit(d, "admin-login-failed", {});
      await this._dirSave(d);
      return { status: 401, error: "wrong_admin_key" };
    }
    d.admin.fails = 0; d.admin.lockUntil = 0;
    const token = hex(randomBytes(32, this.rng));
    d.admin.sessions = d.admin.sessions.filter(s => s.exp > now);
    d.admin.sessions.push({ hash: await sha256(token), created: now, exp: now + 12 * 3600 * 1000 });
    if (d.admin.sessions.length > 3) d.admin.sessions = d.admin.sessions.slice(-3);
    this._audit(d, "admin-login", {});
    await this._dirSave(d);
    return { status: 200, adminToken: token };
  }
  async _adminGate(body) {
    const d = await this._dirLoad();
    if (!(await this._adminAuth(d, body && body.adminToken)))
      return { err: { status: 401, error: "bad_admin_token" } };
    return { d };
  }
  async adminLogout(body) {
    const d = await this._dirLoad();
    if (typeof (body && body.adminToken) === "string") {
      const h = await sha256(body.adminToken);
      d.admin.sessions = d.admin.sessions.filter(s => !timingSafeEqual(s.hash, h));
      await this._dirSave(d);
    }
    return { status: 200, ok: true };
  }
  async adminChangeKey(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const newKey = String(body && body.newKey || "");
    if (newKey.length < 10 || newKey.length > 200)
      return { status: 400, error: "admin_key_short" };
    d.admin.keyHash = await this._hashSecret(newKey);
    d.admin.sessions = [];   /* key ပြောင်းရင် session အဟောင်း ပယ်ဖျက် */
    this._audit(d, "admin-key-changed", {});
    await this._dirSave(d);
    return { status: 200, ok: true, relogin: true };
  }
  async adminOrders(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const filter = String(body && body.filter || "pending");
    let list = Object.values(d.orders).sort((a, b) => b.createdAt - a.createdAt);
    if (filter !== "all") list = list.filter(o => o.status === filter);
    return { status: 200, orders: list.slice(0, 100).map(o => this._orderView(o)),
      pendingCount: Object.values(d.orders).filter(o => o.status === "pending").length };
  }
  async adminOrderApprove(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const o = d.orders[String(body && body.code || "").toUpperCase().trim()];
    if (!o) return { status: 404, error: "order_not_found" };
    if (o.status === "approved")
      return { status: 200, ok: true, already: true, order: this._orderView(o) };
    if (o.status === "awaiting_payment") return { status: 409, error: "slip_missing" };
    if (o.status !== "pending") return { status: 409, error: "order_closed" };
    if (!this.callAccount) return { status: 501, error: "payment_not_deployed" };
    const credit = await this.callAccount(o.nameKey, "int-adjust-coins",
      { delta: o.coins, why: "payment", ref: "order:" + o.code });
    if (!credit || credit.status !== 200) return { status: 502, error: "credit_failed" };
    o.status = "approved"; o.decidedAt = this.now();
    this._audit(d, "order-approved",
      { code: o.code, name: o.name, coins: o.coins, priceKyat: o.priceKyat, method: o.method });
    await this._dirSave(d);
    return { status: 200, ok: true, already: !!credit.already,
             order: this._orderView(o), userCoins: credit.coins };
  }
  async adminOrderReject(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const o = d.orders[String(body && body.code || "").toUpperCase().trim()];
    if (!o) return { status: 404, error: "order_not_found" };
    if (o.status !== "pending" && o.status !== "awaiting_payment")
      return { status: 409, error: "order_closed" };
    const reason = String(body && body.reason || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (reason.length < 2) return { status: 400, error: "reason_required" };
    o.status = "rejected"; o.rejectReason = reason; o.decidedAt = this.now();
    this._audit(d, "order-rejected", { code: o.code, name: o.name, reason });
    await this._dirSave(d);
    return { status: 200, ok: true, order: this._orderView(o) };
  }
  async adminUserSearch(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const q = nameKey(body && body.query);
    if (q.length < 2) return { status: 400, error: "query_short" };
    const all = Object.values(d.index);
    const hits = all.filter(e => e.nameKey === q)
      .concat(all.filter(e => e.nameKey !== q && e.nameKey.startsWith(q))
        .sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0))).slice(0, 10);
    const users = [];
    for (const e of hits) {
      let detail = null;
      if (this.callAccount) {
        const r = await this.callAccount(e.nameKey, "int-admin-user", {});
        if (r && r.status === 200) detail = r.user;
      }
      users.push(detail || { name: e.name, level: e.level, character: e.character,
                             lastActive: e.lastActive, coins: null });
    }
    return { status: 200, users };
  }
  async adminCoinAdjust(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const targetKey = nameKey(body && body.target);
    const delta = Math.floor(Number(body && body.delta) || 0);
    const reason = String(body && body.reason || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (!targetKey) return { status: 400, error: "bad_target" };
    if (!delta || Math.abs(delta) > 100000) return { status: 400, error: "bad_delta" };
    if (reason.length < 2) return { status: 400, error: "reason_required" };
    if (!this.callAccount) return { status: 501, error: "payment_not_deployed" };
    const ref = "admin:" + (String(body && body.ref || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40)
      || this._genId("ADJ-"));
    const r = await this.callAccount(targetKey, "int-adjust-coins",
      { delta, why: "admin-adjust", ref });
    if (!r || r.status !== 200) return r || { status: 502, error: "adjust_failed" };
    if (!r.already) {
      this._audit(d, "coin-adjust",
        { target: (d.index[targetKey] || {}).name || targetKey, delta, applied: r.applied, reason, ref });
      await this._dirSave(d);
    }
    return { status: 200, ok: true, already: !!r.already, coins: r.coins, applied: r.applied };
  }
  async adminReports(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const counts = {};
    Object.entries(d.reportsByUser).forEach(([userKey, ids]) => {
      (ids || []).forEach(id => {
        if (!counts[id]) counts[id] = { id, count: 0, reporters: [] };
        counts[id].count++;
        if (counts[id].reporters.length < 10)
          counts[id].reporters.push((d.index[userKey] || {}).name || userKey);
      });
    });
    const byId = {};
    QUESTIONS.forEach(q => { byId[q.id] = q; });
    const reports = Object.values(counts).sort((a, b) => b.count - a.count).slice(0, 100)
      .map(r => ({ ...r, question: byId[r.id] ? byId[r.id].q : null,
                   category: byId[r.id] ? byId[r.id].category : null,
                   correct: byId[r.id] ? byId[r.id].correct : null,
                   review: (d.questionReview[r.id] || {}).status || "open" }));
    return { status: 200, reports,
      excludedCount: Object.values(d.questionReview)
        .filter(v => v.status === "exclude").length };
  }
  async adminStats(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    const orders = Object.values(d.orders);
    const byStatus = {};
    orders.forEach(o => { byStatus[o.status] = (byStatus[o.status] || 0) + 1; });
    const approved = orders.filter(o => o.status === "approved");
    return { status: 200, stats: {
      accounts: Object.keys(d.index).length,
      ordersTotal: orders.length, byStatus,
      approvedKyat: approved.reduce((a, o) => a + o.priceKyat, 0),
      approvedCoins: approved.reduce((a, o) => a + o.coins, 0),
      reportedQuestions: new Set([].concat(...Object.values(d.reportsByUser))).size,
      avatars: Object.values(d.index).filter(e => e.avatarVersion).length,
      avatarReports: Object.keys(d.avatarReports).length,
      challenges: Object.keys(d.challenges).length,
      chatReports: Object.values(d.chatReports).filter(r => r.status === "open").length,
      excludedQuestions: Object.values(d.questionReview).filter(v => v.status === "exclude").length
    } };
  }
  async adminAudit(body) {
    const { d, err } = await this._adminGate(body); if (err) return err;
    return { status: 200, audit: d.audit.slice(-100).reverse() };
  }

  async handle(action, body) {
    for (let attempt = 0; ; attempt++) {
      try { return await this._handleOnce(action, body); }
      catch (e) {
        if (!e || e.code !== "SQ_CONFLICT" || attempt >= 6) throw e;
        await new Promise(r => setTimeout(r, 15 * (attempt + 1)));
      }
    }
  }
  async _handleOnce(action, body) {
    switch (action) {
      case "register": return this.register(body);
      case "login": return this.login(body);
      case "recover": return this.recover(body);
      case "me": return this.me(body);
      case "sync": return this.sync(body);
      case "logout": return this.logout(body);
      case "account-delete": return this.accountDelete(body);
      case "chat-report": return this.chatReport(body);
      /* v28 profile photo */
      case "avatar-set": return this.avatarSet(body);
      case "avatar-remove": return this.avatarRemove(body);
      case "avatar-report": return this.avatarReport(body);
      case "avatar-get": return this.avatarGet(body);
      /* Step 2 public */
      case "friends-search": return this.friendsSearch(body);
      case "friends-state": return this.friendsState(body);
      case "friend-request": return this.friendRequest(body);
      case "friend-respond": return this.friendRespond(body);
      case "friend-remove": return this.friendRemove(body);
      case "friend-block": return this.friendBlock(body);
      case "friend-unblock": return this.friendUnblock(body);
      case "notifications": return this.notifications(body);
      case "challenge-create": return this.challengeCreate(body);
      case "challenge-play": return this.challengePlay(body);
      case "challenge-submit": return this.challengeSubmit(body);
      case "challenge-decline": return this.challengeDecline(body);
      case "live-invite-create": return this.liveInviteCreate(body);
      case "live-invite-redeem": return this.liveInviteRedeem(body);
      /* v30 tournament: board public (guest view), play account-only */
      case "tournament-board": return this.tournamentBoard(body);
      case "tournament-start": return this.tournamentStart(body);
      case "tournament-answer": return this.tournamentAnswer(body);
      /* v30 rooms + push */
      case "room-create": return this.roomCreate(body);
      case "room-lookup": return this.roomLookup(body);
      case "push-config": return this.pushConfig(body);
      case "push-subscribe": return this.pushSubscribe(body);
      case "push-unsubscribe": return this.pushUnsubscribe(body);
      /* Step 4 public (user orders) */
      case "order-create": return this.orderCreate(body);
      case "order-submit-slip": return this.orderSubmitSlip(body);
      case "order-cancel": return this.orderCancel(body);
      case "orders-mine": return this.ordersMine(body);
      /* Step 4 admin (directory DO သာ — index.js က /admin/* route ဖြင့် ပို့သည်) */
      case "admin-login": return this.adminLogin(body);
      case "admin-logout": return this.adminLogout(body);
      case "admin-change-key": return this.adminChangeKey(body);
      case "admin-orders": return this.adminOrders(body);
      case "admin-order-approve": return this.adminOrderApprove(body);
      case "admin-order-reject": return this.adminOrderReject(body);
      case "admin-user-search": return this.adminUserSearch(body);
      case "admin-coin-adjust": return this.adminCoinAdjust(body);
      case "admin-reports": return this.adminReports(body);
      case "admin-stats": return this.adminStats(body);
      case "admin-audit": return this.adminAudit(body);
      case "admin-avatar-reports": return this.adminAvatarReports(body);
      case "admin-avatar-remove": return this.adminAvatarRemove(body);
      case "admin-errors": return this.adminErrors(body);
      case "admin-chat-reports": return this.adminChatReports(body);
      case "admin-chat-report-review": return this.adminChatReportReview(body);
      case "admin-question-review": return this.adminQuestionReview(body);
      case "admin-analytics": return this.adminAnalytics(body);
      case "admin-export": return this.adminExport(body);
      case "client-error": return this.dirClientError(body);
      /* internal DO-to-DO only */
      case "int-check-block": return this.intCheckBlock(body);
      case "int-request-add": return this.intRequestAdd(body);
      case "int-request-remove": return this.intRequestRemove(body);
      case "int-friend-accept": return this.intFriendAccept(body);
      case "int-friend-remove": return this.intFriendRemove(body);
      case "int-credit": return this.intCredit(body);
      case "int-adjust-coins": return this.intAdjustCoins(body);
      case "int-admin-user": return this.intAdminUser(body);
      case "int-tally": return this.intTally(body);
      case "int-avatar-remove-admin": return this.intAvatarRemoveAdmin(body);
      case "int-match-result": return this.intMatchResult(body);
      case "int-push-notify": return this.intPushNotify(body);
      case "dir-upsert": return this.dirUpsert(body);
      case "dir-search": return this.dirSearch(body);
      case "dir-get": return this.dirGet(body);
      case "dir-get-many": return this.dirGetMany(body);
      case "dir-challenge-create": return this.dirChallengeCreate(body);
      case "dir-challenge-play": return this.dirChallengePlay(body);
      case "dir-challenge-submit": return this.dirChallengeSubmit(body);
      case "dir-challenge-decline": return this.dirChallengeDecline(body);
      case "dir-challenges-for": return this.dirChallengesFor(body);
      case "dir-notifications": return this.dirNotifications(body);
      case "dir-invite-create": return this.dirInviteCreate(body);
      case "dir-invite-redeem": return this.dirInviteRedeem(body);
      case "dir-order-create": return this.dirOrderCreate(body);
      case "dir-order-slip": return this.dirOrderSlip(body);
      case "dir-order-cancel": return this.dirOrderCancel(body);
      case "dir-orders-for": return this.dirOrdersFor(body);
      case "dir-avatar-report": return this.dirAvatarReport(body);
      case "dir-avatar-clear-reports": return this.dirAvatarClearReports(body);
      case "dir-tournament-board": return this.dirTournamentBoard(body);
      case "dir-tournament-start": return this.dirTournamentStart(body);
      case "dir-tournament-answer": return this.dirTournamentAnswer(body);
      case "dir-room-create": return this.dirRoomCreate(body);
      case "dir-room-lookup": return this.dirRoomLookup(body);
      case "dir-push-config": return this.dirPushConfig(body);
      case "dir-account-purge": return this.dirAccountPurge(body);
      case "dir-chat-report": return this.dirChatReport(body);
      case "dir-question-excluded": return this.dirQuestionExcluded(body);
      case "analytics": return this.dirAnalytics(body);
      default: return { status: 404, error: "unknown_action" };
    }
  }
}
