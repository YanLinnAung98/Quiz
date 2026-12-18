// ရွှေဉာဏ်စမ်း account + server coin ledger (Step 1)
// Account တစ်ခုချင်းစီကို သီးခြား Durable Object (AccountStore) ထဲ သိမ်းသည် —
// DO name = "acct:" + nameKey မို့ အမည်ထပ်မှုကို DO တစ်ခုတည်းက ဆုံးဖြတ်သည်။
// PIN / recovery code / session token အားလုံး hash သာ သိမ်းသည် (raw မသိမ်း)။
// Storage adapter: { get(key), put(key, value), delete(key) } (async)

export const ACCT_CFG = {
  pinMin: 4, pinMax: 6,
  nameMin: 2, nameMax: 24,
  sessionTtlMs: 90 * 24 * 3600 * 1000,
  maxSessions: 5,
  loginFailLimit: 5, loginLockMs: 15 * 60 * 1000,
  syncMinIntervalMs: 1500,
  // coin ledger ကန့်သတ်ချက် — sync တစ်ကြိမ်နဲ့ တစ်နာရီအတွင်း စုစုပေါင်း
  coinGainPerSync: 6000,        // live ဆု အများဆုံး ◉၅,၀၀၀ + solo/daily
  coinLossPerSync: 5000,
  coinGainPerHour: 20000,
  coinLossPerHour: 20000,
  migrationCoinCap: 20000,      // guest -> account ပထမဆုံး တင်သွင်းမှု cap
  migrationXpCap: 20000,
  coinsHardCap: 1000000
};

const CHARACTERS = ["taikpon", "acheik", "modern", "shan", "golden", "glasses"];
const COSMETICS = ["frame-gold", "frame-jade", "sparkle", "podium-gold", "outfit-thingyan", "victory-dance"];
const POSES = ["wave", "celebrate", "think"];
const FRAMES = ["gold", "teal", "pink", "violet", "rainbow", "ruby", "sapphire", "goldroyal"];
const BGS = ["indigo", "sunset", "jade", "royal", "festival", "nightmarket", "dawn"];
const ENTRANCES = ["none", "spotlight", "confetti", "lantern", "goldrain"];
const BADGES = ["first-win", "wins-10", "streak-7", "perfect-solo", "guess-streak-3", "live-first", "live-champion", "correct-100"];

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

export function defaultProfile(name) {
  return {
    name: normalizeName(name), character: "taikpon",
    coins: 500, xp: 0, games: 0, correctTotal: 0, answeredTotal: 0, bestScore: 0,
    lifelines: { fifty: 1, time: 1 },
    ownedCosmetics: [], equippedCosmetic: null,
    ownedPoses: ["wave"], equippedPose: "wave",
    ownedFrames: ["gold"], equippedFrame: "gold",
    ownedBgs: ["indigo"], equippedBg: "indigo",
    daily: { lastClaim: null, streakDay: 0 },
    missions: { date: null, games: 0, correct: 0, claimed: [] },
    reported: [], roomCode: "QZ-1000",
    feat: { friendCode: "", friends: [], challenges: [], tournament: {},
            settings: { music: true, sfx: true, vibrate: true },
            matches: 0, wins: 0, liveCounted: [] },
    v18: { weekly: { weekStart: null, totalScore: 0, days: {}, tourDates: [] },
           weeklyPrev: null,
           counters: { date: null, week: null, games: 0, correct: 0, soloWins: 0, tourDays: 0, liveMatches: 0, challengeGames: 0 },
           countersDay: { date: null, games: 0, correct: 0, soloWins: 0, liveMatches: 0, challengeGames: 0 },
           missionClaims: { day: { date: null, ids: [] }, week: { week: null, ids: [] } },
           ownedEntrance: ["none"], equippedEntrance: "none",
           mirrorFrame: null, mirrorBg: null, badges: {},
           flags: { perfectSolo: false, liveChampion: false, liveMatchesTotal: 0 },
           guessStreak: 0, bestGuessStreak: 0, liveCounted: [], installed: false }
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
  out.settings = { music: st.music !== false, sfx: st.sfx !== false, vibrate: st.vibrate !== false };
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
  return out;
}

/* client ပို့သော profile ကို သန့်စင်သည် (cap များပါ) — prev က server မှာရှိပြီးသား */
export function sanitizeProfile(p, prev) {
  p = (p && typeof p === "object") ? p : {};
  const out = defaultProfile(prev ? prev.name : "");
  out.name = prev ? prev.name : normalizeName(p.name);
  out.character = pickOne(p.character, CHARACTERS, prev ? prev.character : "taikpon");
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
    if (next.lifelines[k] - prev.lifelines[k] > 6) {
      next.lifelines[k] = prev.lifelines[k] + 6; clamped.push("lifelines." + k);
    }
  });
  /* owned ပစ္စည်း တစ်ကြိမ် အသစ် ၃ ခုထက်မပို */
  const ownCap = (nextList, prevList, field) => {
    const added = nextList.filter(x => !prevList.includes(x));
    if (added.length > 3) {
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
  /* feat stats monotonic */
  ["matches", "wins"].forEach(k => {
    if (next.feat[k] < prev.feat[k]) { next.feat[k] = prev.feat[k]; clamped.push("feat." + k); }
    else if (next.feat[k] - prev.feat[k] > 10) { next.feat[k] = prev.feat[k] + 10; clamped.push("feat." + k); }
  });
  return { profile: next, coinDelta: next.coins - prev.coins, clamped };
}

/* ---------- account core ---------- */
export class AccountCore {
  constructor(storage, opts = {}) {
    this.storage = storage;
    this.now = opts.now || (() => Date.now());
    this.rng = opts.rng || null;
    this.iterations = opts.iterations || 60000;
  }
  async _load() { return (await this.storage.get("account")) || null; }
  /* DO ကို အမည်အလိုက် route လုပ်ထားသော်လည်း အမည်လွဲနေရင် မပေးပါ */
  _nameMismatch(rec, body) {
    return rec && body && body.name && nameKey(body.name) !== rec.nameKey;
  }
  async _save(rec) { await this.storage.put("account", rec); }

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
    const token = await this._newSession(rec);
    await this._save(rec);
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
    rec.loginFails = 0; rec.lockUntil = 0;
    const token = await this._newSession(rec);
    await this._save(rec);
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
    rec.lastSyncAt = now;
    if (coinDelta !== 0) {
      rec.ledger = (rec.ledger || []).filter(e => e.at > now - 24 * 3600 * 1000);
      rec.ledger.push({ at: now, delta: coinDelta, why: str(body.why, 24) || "sync" });
      if (rec.ledger.length > 200) rec.ledger = rec.ledger.slice(-200);
    }
    await this._save(rec);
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

  async handle(action, body) {
    switch (action) {
      case "register": return this.register(body);
      case "login": return this.login(body);
      case "recover": return this.recover(body);
      case "me": return this.me(body);
      case "sync": return this.sync(body);
      case "logout": return this.logout(body);
      default: return { status: 404, error: "unknown_action" };
    }
  }
}
