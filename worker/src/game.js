// ရှင်သန်ဉာဏ်စမ်း — Live survival show game logic (pure, testable)
// Durable Object (index.js) က ဒီ class ကို WebSocket များနှင့် ချိတ်ဆက်ပေးသည်။
// စည်းမျဉ်း: အဖြေမှန်ကို server မှာသာ ထားပြီး lock ချိန်မှ ဖွင့်ပြသည်။
// ကစားနေဆဲ ကစားသူများထံ chat / ခန့်မှန်း % ကို lock မတိုင်ခင် လုံးဝ မပို့ပါ (anti-cheat)။
import { QUESTIONS } from "./questions.js";

export const CFG = {
  maxPlayers: 10,
  minPlayers: 6,
  maxSpectators: 80,
  entryFee: 100,
  prizePerPlayer: 500,
  readyMs: 15000,
  lobbyMs: 8000,
  revealMs: 4500,
  duelRevealMs: 6500, // v18: final-duel (alive<=2 at lock) reveal runs longer
  championMs: 9000,
  reconnectMs: 20000,
  chatSlowMs: 3000,
  chatMaxLen: 120,
  chatKeep: 30,
  guessBroadcastMs: 400,
  reactBroadcastMs: 700,
  botFillWaitMs: 10000 // လူစောင့်ပြီး bot ဖြည့်ချိန်
};
const BOT_NAMES=["အောင်လေး","သီရိ","ကိုဇော်","မေသူ","သူရ","နန္ဒာ","မင်းခန့်","ဖြူဖြူ","ကျော်စွာ","စုစု","ရဲရင့်","ခင်မာ"];
const BOT_CHARS=["taikpon","acheik","modern","shan","golden","glasses"];
const BOT_CHAT=["စိတ်လှုပ်ရှားစရာပဲ!","ဒီပွဲ နိုင်ရမယ်","မေးခွန်းတွေ ခက်လာပြီ","အားလုံး ကြိုးစားကြပါ","နောက်တစ်ကျော့ ဆက်မယ်","ချန်ပီယံ ဖြစ်ချင်တယ်"];

const BAD_WORDS = ["fuck", "shit", "bitch", "asshole", "လီး", "စောက်ရူး", "မေလိုး", "ဖာသည်"];
export function cleanChat(text) {
  let t = String(text || "").replace(/\s+/g, " ").trim().slice(0, CFG.chatMaxLen);
  for (const w of BAD_WORDS) {
    const lower = t.toLowerCase(), wl = w.toLowerCase();
    let out = "", i = 0;
    for (;;) {
      const j = lower.indexOf(wl, i);
      if (j < 0) { out += t.slice(i); break; }
      out += t.slice(i, j) + "***"; i = j + w.length;
    }
    t = out;
  }
  return t;
}
export function questionTimeMs(round) {
  if (round > 13) return 5000;
  if (round > 10) return 7000;
  return 10000;
}
function difficultyPool(round) {
  if (round <= 3) return ["easy", "medium"];
  if (round <= 6) return ["medium", "easy"];
  return ["hard", "medium"];
}

let seq = 0;
export class RoomGame {
  // opts: { send(client, msg), now(), random(), schedule(fn, ms)->id, cancel(id), questions }
  constructor(opts = {}) {
    this.send = opts.send || (() => {});
    this.now = opts.now || (() => Date.now());
    this.random = opts.random || Math.random;
    this.schedule = opts.schedule || ((fn, ms) => setTimeout(fn, ms));
    this.cancel = opts.cancel || (id => clearTimeout(id));
    this.questions = opts.questions || QUESTIONS;
    this.botsEnabled = opts.bots !== false;
    this.clients = new Map();      // id -> client {id,name,char,cosmetic,role,token,connected,...}
    this.byToken = new Map();      // token -> client id
    this.seats = [];               // player client ids (match forming / playing)
    this.queue = [];               // waiting client ids
    this.phase = "idle";           // idle|ready|lobby|question|reveal|champion
    this.round = 0;
    this.matchId = Math.floor(this.now() / 1000); // restart ပြီးလည်း client entry/prize key မထပ်စေရန်
    this.alive = new Set();
    this.choices = new Map();      // id -> 0|1
    this.current = null;           // {qid,q,choices,correct,category,difficulty,explanation,endsAt}
    this.usedQ = new Set();
    this.guesses = new Map();      // spectator id -> 0|1
    this.chatLog = [];
    this.heldChat = [];            // active players အတွက် lock အထိ ထိန်းထားသော chat
    this.reactions = { clap: 0, heart: 0, wow: 0, laugh: 0 };
    this.pendingRefunds = new Map(); // token -> amount
    this.cooldown = new Map();     // token -> matches to wait (champion)
    this.timers = {};
    this.lastGuessBroadcast = 0;
    this.lastReactBroadcast = 0;
    this.prize = 0;
    this.championId = null;
    this.duel = false; // v18: alive===2 at question start
  }

  /* ---------- helpers ---------- */
  _timer(name, fn, ms) { this._clear(name); this.timers[name] = this.schedule(fn, ms); }
  _clear(name) { if (this.timers[name] != null) { this.cancel(this.timers[name]); delete this.timers[name]; } }
  _emit(client, msg) { if (client && client.connected && !client.bot) this.send(client, msg); }
  _all() { return [...this.clients.values()]; }
  _spectators() { return this._all().filter(c => c.role === "spectator" || c.role === "queue"); }
  _activePlayers() { return this.seats.map(id => this.clients.get(id)).filter(c => c && this.alive.has(c.id) && this.phase !== "champion"); }
  _isActive(c) { return this.seats.includes(c.id) && this.alive.has(c.id) && ["lobby", "question", "reveal"].includes(this.phase); }
  watching() { return this._spectators().filter(c => c.connected).length; }

  publicPlayers(revealChoices) {
    return this.seats.map((id, i) => {
      const c = this.clients.get(id);
      if (!c) return null;
      const p = {
        id: c.id, seat: i + 1, name: c.name, char: c.char, cosmetic: c.cosmetic || null,
        ready: !!c.ready, bot: !!c.bot, alive: this.alive.has(c.id) || ["idle", "ready", "lobby"].includes(this.phase),
        connected: c.connected, eliminated: c.eliminatedRound || null
      };
      if (revealChoices && this.choices.has(c.id)) p.choice = this.choices.get(c.id);
      return p;
    }).filter(Boolean);
  }
  stateFor(c) {
    const reveal = ["reveal", "champion"].includes(this.phase);
    const st = {
      type: "state", phase: this.phase, round: this.round, matchId: this.matchId,
      players: this.publicPlayers(reveal),
      queueLength: this.queue.length,
      queuePos: c.role === "queue" ? this.queue.indexOf(c.id) + 1 : null,
      role: c.role, watching: this.watching(),
      entryFee: CFG.entryFee,
      prize: (this.phase === "champion" && this.championId && (this.clients.get(this.championId) || {}).bot)
        ? 0 : this.prize || CFG.prizePerPlayer * Math.max(this.seats.length, CFG.minPlayers),
      minPlayers: CFG.minPlayers, maxPlayers: CFG.maxPlayers,
      aliveCount: this.alive.size,
      duel: !!this.duel && ["question", "reveal"].includes(this.phase),
      difficulty: this.current ? this.current.difficulty : null,
      phaseEndsAt: this.phaseEndsAt || null,
      champion: this.championId ? (this.clients.get(this.championId) || {}).name || null : null,
      championId: this.championId
    };
    if (this.current && ["question", "reveal"].includes(this.phase)) {
      st.question = {
        round: this.round, q: this.current.q, choices: this.current.choices,
        category: this.current.category, difficulty: this.current.difficulty,
        endsAt: this.current.endsAt, durationMs: this.current.durationMs,
        aliveCount: this.alive.size, duel: !!this.duel
      };
      if (this.choices.has(c.id)) st.myChoice = this.choices.get(c.id);
      if (reveal) {
        st.question.correct = this.current.correct;
        st.question.explanation = this.current.explanation;
      }
    }
    // anti-cheat: ကစားနေဆဲသူထံ chat/guess မပို့ပါ
    if (!this._isActive(c) || reveal) {
      st.chat = this.chatLog.slice(-CFG.chatKeep);
      st.guess = this.guessSummary();
    }
    return st;
  }
  broadcastState() { for (const c of this._all()) this._emit(c, this.stateFor(c)); }
  guessSummary() {
    let l = 0, r = 0;
    for (const v of this.guesses.values()) (v === 0 ? l++ : r++);
    const total = l + r;
    return { left: l, right: r, total, pctLeft: total ? Math.round(l / total * 100) : 50, pctRight: total ? 100 - Math.round(l / total * 100) : 50 };
  }

  /* ---------- join / leave ---------- */
  join(conn, msg) {
    // reconnect with token (tab နှစ်ခု ဖွင့်ထားလည်း seat နှစ်ခု မဖြစ်စေရန် အဟောင်းကို လွှဲယူသည်)
    if (msg.token && this.byToken.has(msg.token)) {
      const old = this.clients.get(this.byToken.get(msg.token));
      if (old) {
        old.connected = true; old.conn = conn; conn.clientId = old.id;
        this._clear("dc-" + old.id);
        if (msg.name && String(msg.name).trim()) old.name = String(msg.name).trim().slice(0, 24);
        if (BOT_CHARS.includes(msg.char)) old.char = msg.char;
        if (msg.cosmetic && /^p\df\db\d$/.test(String(msg.cosmetic))) old.cosmetic = String(msg.cosmetic);
        // ရည်ရွယ်ချက် ပြောင်းလာရင် (play<->watch) ပွဲမစသေးခင် လိုက်ပြောင်းပေးသည်
        if (msg.spectate && (old.role === "player" || old.role === "queue")
            && ["idle", "ready"].includes(this.phase)) {
          this.seats = this.seats.filter(id => id !== old.id);
          this.queue = this.queue.filter(id => id !== old.id);
          old.role = "spectator"; old.ready = false;
          this._fillSeats(); this._scheduleBotFill();
        } else if (!msg.spectate && old.role === "spectator") {
          this._trySeat(old);
        }
        this._emit(old, { type: "welcome", id: old.id, token: old.token, role: old.role, reconnected: true });
        this._flushRefund(old);
        this._maybeChargeEntry(old);
        this._emit(old, this.stateFor(old));
        this._maybeStartReady();
        this.broadcastState();
        return old;
      }
    }
    const nonPlayers = this._spectators().filter(c => c.connected).length;
    const wantPlay = !msg.spectate;
    const canSeat = wantPlay && ["idle", "ready"].includes(this.phase)
      && this.queue.length === 0 && this.seats.length < CFG.maxPlayers
      && !(this.cooldown.get(msg.token) > 0);
    if (!canSeat && nonPlayers >= CFG.maxSpectators) {
      this.send({ conn }, { type: "roomFull", message: "အခန်းပြည့်နေပါပြီ — ခဏနေမှ ပြန်ဝင်ကြည့်ပါ" });
      return null;
    }
    const c = {
      id: "c" + (++seq), conn, connected: true,
      name: String(msg.name || "").trim().slice(0, 24) || "ဧည့်သည်",
      char: BOT_CHARS.includes(msg.char) ? msg.char : "taikpon",
      cosmetic: msg.cosmetic && /^p\df\db\d$/.test(String(msg.cosmetic)) ? String(msg.cosmetic) : null,
      token: msg.token || ("t" + (++seq) + "-" + Math.floor(this.random() * 1e9)),
      role: "spectator", ready: false, lastChatAt: 0, eliminatedRound: null
    };
    conn.clientId = c.id;
    this.clients.set(c.id, c);
    this.byToken.set(c.token, c.id);
    if (canSeat) { c.role = "player"; this.seats.push(c.id); }
    else if (wantPlay) { c.role = "queue"; this.queue.push(c.id); }
    this._emit(c, { type: "welcome", id: c.id, token: c.token, role: c.role });
    this._flushRefund(c);
    this._emit(c, this.stateFor(c));
    this._maybeStartReady();
    this._scheduleBotFill();
    this.broadcastState();
    return c;
  }
  _trySeat(c) {
    if (!["idle", "ready"].includes(this.phase)) { c.role = "queue"; if (!this.queue.includes(c.id)) this.queue.push(c.id); return; }
    if (this.queue.length === 0 && this.seats.length < CFG.maxPlayers && !(this.cooldown.get(c.token) > 0)) {
      c.role = "player"; if (!this.seats.includes(c.id)) this.seats.push(c.id);
    } else { c.role = "queue"; if (!this.queue.includes(c.id)) this.queue.push(c.id); this._fillSeats(); }
    this._scheduleBotFill();
  }
  _queueRefund(token, amount, reason) {
    const prev = this.pendingRefunds.get(token);
    const prevAmt = prev ? (typeof prev === "number" ? prev : prev.amount) : 0;
    this.pendingRefunds.set(token, { amount: prevAmt + amount, reason });
  }
  _maybeChargeEntry(c) {
    /* ပွဲစချိန် offline ဖြစ်နေလို့ ဝင်ကြေး မနှုတ်ရသေးသူ ပြန်ဝင်လာရင် အခုမှ နှုတ်သည် */
    if (c.role === "player" && this.seats.includes(c.id) && !c.entryPaid
        && ["lobby", "question", "reveal"].includes(this.phase)) {
      c.entryPaid = true;
      this._emit(c, { type: "entry", matchId: this.matchId, amount: CFG.entryFee, prize: this.prize });
    }
  }
  _flushRefund(c) {
    const r = this.pendingRefunds.get(c.token);
    if (r) {
      this.pendingRefunds.delete(c.token);
      const amount = typeof r === "number" ? r : r.amount;
      this._emit(c, { type: "refund", amount, reason: (r && r.reason) || "disconnect" });
    }
  }
  disconnect(conn) {
    const c = this.clients.get(conn.clientId);
    if (!c) return;
    c.connected = false;
    if (c.role === "spectator") {
      this.clients.delete(c.id); this.guesses.delete(c.id);
      if (this.byToken.get(c.token) === c.id) this.byToken.delete(c.token);
      this.broadcastState(); return;
    }
    if (c.role === "queue") {
      this.queue = this.queue.filter(id => id !== c.id);
      this.clients.delete(c.id); this.guesses.delete(c.id);
      if (this.byToken.get(c.token) === c.id) this.byToken.delete(c.token);
      this.broadcastState(); return;
    }
    // player: 20s reconnect grace
    this._timer("dc-" + c.id, () => this._graceExpired(c), CFG.reconnectMs);
    this.broadcastState();
  }
  _graceExpired(c) {
    if (c.connected) return;
    const inMatch = ["lobby", "question", "reveal"].includes(this.phase) && this.alive.has(c.id);
    if (inMatch) {
      this.alive.delete(c.id);
      c.eliminatedRound = this.round;
      // entry fee refund — တကယ် နှုတ်ထားမှသာ ပြန်ပေးသည်
      if (c.entryPaid) this._queueRefund(c.token, CFG.entryFee, "disconnect");
      c.entryPaid = false;
      this._broadcast({ type: "eliminated", id: c.id, name: c.name, reason: "disconnect" });
      if (this.phase === "question" && this.alive.size <= 1) this._lockRound();
      else if (this.alive.size === 1 && this.phase === "reveal") { /* reveal timer handles */ }
    } else if (["lobby", "question", "reveal", "champion"].includes(this.phase)
        && this.seats.includes(c.id)) {
      /* ပွဲထဲမှာ ထွက်ပြီးသား/ချန်ပီယံ offline — seat နဲ့ မှတ်တမ်းကို ပွဲပြီးချိန်ထိ ထိန်းထားသည်
         (bot champion ဝင်ကြေးပြန် / ချန်ပီယံဆု မပျောက်စေရန်၊ rotate မှာ ရှင်းမည်) */
      this.guesses.delete(c.id);
      this.broadcastState();
      return;
    } else {
      this.seats = this.seats.filter(id => id !== c.id);
    }
    this.clients.delete(c.id);
    this.guesses.delete(c.id);
    if (this.byToken.get(c.token) === c.id) this.byToken.delete(c.token);
    if (["idle", "ready"].includes(this.phase)) this._fillSeats();
    this.broadcastState();
  }
  leave(c) { // voluntary leave
    if (c.role === "queue") this.queue = this.queue.filter(id => id !== c.id);
    if (c.role === "player" && ["idle", "ready"].includes(this.phase)) {
      this.seats = this.seats.filter(id => id !== c.id);
      this._fillSeats(); this._scheduleBotFill();
    } else if (c.role === "player" && ["lobby", "question", "reveal"].includes(this.phase)
        && this.alive.has(c.id)) {
      /* ပွဲထဲက ကိုယ်တိုင်ထွက်ရင် ချက်ချင်း ထွက်ပြီး ဝင်ကြေး ပြန်မရပါ */
      this.alive.delete(c.id);
      c.eliminatedRound = this.round;
      c.entryPaid = false;
      this._broadcast({ type: "eliminated", id: c.id, name: c.name, reason: "leave" });
      if (this.phase === "question" && this.alive.size <= 1) this._lockRound();
    }
    c.role = "spectator"; c.ready = false;
    this.broadcastState();
  }

  /* ---------- match forming ---------- */
  _fillSeats() {
    if (!["idle", "ready"].includes(this.phase)) return;
    while (this.seats.length < CFG.maxPlayers && this.queue.length) {
      const id = this.queue[0];
      const c = this.clients.get(id);
      if (!c || !c.connected) { this.queue.shift(); if (c) c.role = "spectator"; continue; }
      if (this.cooldown.get(c.token) > 0) {
        // champion cooldown: နေရာလွတ်နေရင်တောင် ၂ ပွဲ စောင့်ရမည်
        const others = this.queue.slice(1).some(qid => !(this.cooldown.get((this.clients.get(qid) || {}).token) > 0));
        if (!others) break;
        this.queue.push(this.queue.shift());
        continue;
      }
      this.queue.shift();
      c.role = "player"; c.ready = false; c.eliminatedRound = null;
      this.seats.push(id);
    }
    this._maybeStartReady();
  }
  _realSeats() { return this.seats.filter(id => { const c=this.clients.get(id); return c && !c.bot; }); }
  _scheduleBotFill() {
    if (!this.botsEnabled) return;
    if (!["idle","ready"].includes(this.phase)) return;
    if (this._realSeats().length === 0 || this.seats.length >= CFG.maxPlayers) return;
    if (this.timers.botfill != null) return;
    this._timer("botfill", () => { delete this.timers.botfill; this._fillBots(); }, CFG.botFillWaitMs);
  }
  _fillBots() {
    if (!["idle","ready"].includes(this.phase)) return;
    if (this._realSeats().length === 0) return;
    this._fillBotsNoStart();
    this._broadcast({ type: "botsJoined", count: this.seats.filter(id=>(this.clients.get(id)||{}).bot).length });
    if (this.phase === "idle") this._startReady();
    else if (this.seats.every(id => (this.clients.get(id)||{}).ready)) { this._clear("phase"); this._startLobby(); }
    else this.broadcastState();
  }
  _fillBotsSilent() { const ph=this.phase; this.phase="idle"; const t=this.timers.phase; this._fillBotsNoStart(); this.phase=ph; }
  _fillBotsNoStart() {
    const usedNames = new Set(this.seats.map(id => (this.clients.get(id)||{}).name));
    let ni = 0;
    while (this.seats.length < CFG.maxPlayers) {
      while (ni < BOT_NAMES.length && usedNames.has(BOT_NAMES[ni])) ni++;
      const name = BOT_NAMES[ni % BOT_NAMES.length]; ni++;
      const c = { id: "bot" + (++seq), conn: null, connected: true, bot: true,
        name, char: BOT_CHARS[Math.floor(this.random()*BOT_CHARS.length)],
        cosmetic: null, token: "bot-t" + seq, role: "player", ready: true,
        lastChatAt: 0, eliminatedRound: null, skill: 0.55 + this.random()*0.25 };
      this.clients.set(c.id, c); this.seats.push(c.id);
    }
  }
  _removeBots() {
    for (const id of [...this.seats]) { const c=this.clients.get(id); if (c && c.bot) this.clients.delete(id); }
    this.seats = this.seats.filter(id => this.clients.has(id));
  }
  _maybeStartReady() {
    if (this.phase === "idle" && this.seats.length >= CFG.minPlayers) this._startReady();
  }
  _startReady() {
    this.phase = "ready";
    this.phaseEndsAt = this.now() + CFG.readyMs;
    for (const id of this.seats) { const c = this.clients.get(id); if (c) c.ready = !!c.bot; }
    this._broadcast({ type: "readyCheck", endsAt: this.phaseEndsAt, seconds: CFG.readyMs / 1000 });
    this._timer("phase", () => this._readyTimeout(), CFG.readyMs);
    this.broadcastState();
  }
  _readyTimeout() {
    const readyIds = this.seats.filter(id => (this.clients.get(id) || {}).ready);
    const notReady = this.seats.filter(id => !readyIds.includes(id));
    for (const id of notReady) {
      const c = this.clients.get(id);
      if (c && c.connected) { c.role = "queue"; c.ready = false; this.queue.push(id); }
      else if (c) { c.role = "spectator"; c.ready = false; }
    }
    this.seats = readyIds;
    const realReady = this._realSeats().length;
    if (realReady === 0) { this._removeBots(); this.phase = "idle"; this.phaseEndsAt = null; this._fillSeats(); this.broadcastState(); return; }
    if (this.botsEnabled && this.seats.length < CFG.maxPlayers) this._fillBots();
    if (this.seats.length >= CFG.minPlayers) this._startLobby();
    else {
      this.phase = "idle"; this.phaseEndsAt = null;
      this._fillSeats();
      this.broadcastState();
    }
  }
  ready(c) {
    if (c.role !== "player") return;
    if (this.phase === "idle" && this.seats.length >= CFG.minPlayers) { this._startReady(); }
    if (this.phase !== "ready") return;
    c.ready = true;
    this.broadcastState();
    if (this.seats.every(id => (this.clients.get(id) || {}).ready) && this.seats.length >= CFG.minPlayers) {
      this._clear("phase");
      this._startLobby();
    }
  }
  _startLobby() {
    this._clear("botfill");
    if (this.botsEnabled && this.seats.length < CFG.maxPlayers && this._realSeats().length > 0) this._fillBotsSilent();
    this.phase = "lobby";
    this.matchId++;
    this.round = 0;
    this.duel = false;
    this.usedQ.clear();
    this.championId = null;
    this.alive = new Set(this.seats);
    for (const id of this.seats) { const c = this.clients.get(id); if (c) { c.eliminatedRound = null; c.ready = true; } }
    this.prize = CFG.prizePerPlayer * this.seats.length;
    this.phaseEndsAt = this.now() + CFG.lobbyMs;
    // champion cooldown လျော့ (ပွဲအသစ် စတိုင်း)
    for (const [tok, n] of this.cooldown) { if (n > 0) this.cooldown.set(tok, n - 1); }
    for (const id of this.seats) {
      const c = this.clients.get(id);
      if (!c || c.bot) continue;
      c.entryPaid = !!c.connected;
      if (c.connected) this._emit(c, { type: "entry", matchId: this.matchId, amount: CFG.entryFee, prize: this.prize });
    }
    this._botChatMaybe();
    this._broadcast({ type: "lobby", endsAt: this.phaseEndsAt, prize: this.prize, players: this.seats.length });
    this._timer("phase", () => this._nextRound(), CFG.lobbyMs);
    this.broadcastState();
  }

  /* ---------- rounds ---------- */
  _pickQuestion() {
    const pool = difficultyPool(this.round);
    let candidates = this.questions.filter(q => pool.includes(q.difficulty) && !this.usedQ.has(q.id));
    if (!candidates.length) candidates = this.questions.filter(q => !this.usedQ.has(q.id));
    if (!candidates.length) { this.usedQ.clear(); candidates = this.questions.slice(); }
    const q = candidates[Math.floor(this.random() * candidates.length)];
    this.usedQ.add(q.id);
    const wrong = q.wrong[Math.floor(this.random() * q.wrong.length)];
    const correctSide = this.random() < 0.5 ? 0 : 1;
    const choices = correctSide === 0 ? [q.correct, wrong] : [wrong, q.correct];
    return { qid: q.id, q: q.q, choices, correct: correctSide, category: q.category, difficulty: q.difficulty, explanation: q.explanation };
  }
  _nextRound() {
    if (this.alive.size <= 1) { this._finishMatch(); return; }
    this.round++;
    this.phase = "question";
    this.choices.clear();
    this.guesses.clear();
    this.heldChat = [];
    this.reactions = { clap: 0, heart: 0, wow: 0, laugh: 0 };
    const durationMs = questionTimeMs(this.round);
    this.duel = this.alive.size === 2;
    this.current = { ...this._pickQuestion(), durationMs, endsAt: this.now() + durationMs };
    this.phaseEndsAt = this.current.endsAt;
    // အဖြေမှန် မပါသော question message
    this._broadcast({
      type: "question", round: this.round, q: this.current.q, choices: this.current.choices,
      category: this.current.category, difficulty: this.current.difficulty,
      endsAt: this.current.endsAt, durationMs, aliveCount: this.alive.size,
      duel: this.duel
    });
    this._timer("phase", () => this._lockRound(), durationMs);
    this.broadcastState();
    this._scheduleBotAnswers(durationMs);
  }
  _scheduleBotAnswers(durationMs) {
    for (const id of [...this.alive]) {
      const c = this.clients.get(id);
      if (!c || !c.bot) continue;
      const delay = 1200 + this.random() * Math.max(1000, durationMs - 3000);
      this._timer("botans-" + id, () => {
        if (this.phase !== "question" || !this.alive.has(id)) return;
        const correct = this.current.correct;
        const side = this.random() < c.skill ? correct : 1 - correct;
        this.choose(c, side);
        if (this.random() < 0.2) { // sometimes switch
          this._timer("botsw-" + id, () => {
            if (this.phase === "question" && this.alive.has(id)) this.choose(c, 1 - side);
          }, 800 + this.random() * 1500);
        }
      }, delay);
    }
  }
  _botChatMaybe() {
    const bots = this.seats.map(id=>this.clients.get(id)).filter(c=>c&&c.bot);
    if (!bots.length || this.random() > 0.6) return;
    const b = bots[Math.floor(this.random()*bots.length)];
    this._timer("botchat", () => { b.lastChatAt = 0; this.chat(b, BOT_CHAT[Math.floor(this.random()*BOT_CHAT.length)]); }, 1500 + this.random()*3000);
  }
  choose(c, side) {
    if (this.phase !== "question" || !this.alive.has(c.id)) return;
    if (side !== 0 && side !== 1) return;
    this.choices.set(c.id, side); // lock မတိုင်ခင် ပြောင်းနိုင်သည်
    this._emit(c, { type: "myChoice", side, round: this.round });
    // ဘက်ရွေးမှု position ကို အားလုံးမြင်ရသည် (chat/guess/အဖြေသာ ဝှက်ထားသည်)
    this._broadcast({ type: "positions", choices: Object.fromEntries(this.choices) });
  }
  _lockRound() {
    if (this.phase !== "question") return;
    this._clear("phase");
    this.phase = "reveal";
    const aliveBefore = this.alive.size;
    const duel = aliveBefore <= 2;
    this.duel = duel;
    const revealMs = duel ? CFG.duelRevealMs : CFG.revealMs;
    this.phaseEndsAt = this.now() + revealMs;
    const correct = this.current.correct;
    const aliveIds = [...this.alive];
    const wrongIds = aliveIds.filter(id => this.choices.get(id) !== correct);
    const rightIds = aliveIds.filter(id => this.choices.get(id) === correct);
    let revive = false;
    let eliminated = [];
    if (rightIds.length === 0) {
      revive = true; // အားလုံးမှား — revive round, မည်သူမျှ မထွက်ရ
    } else {
      eliminated = wrongIds;
      for (const id of eliminated) {
        this.alive.delete(id);
        const c = this.clients.get(id);
        if (c) c.eliminatedRound = this.round;
      }
    }
    this._broadcast({
      type: "reveal", round: this.round, correct, explanation: this.current.explanation,
      eliminated, alive: [...this.alive], aliveCount: this.alive.size, revive, duel,
      endsAt: this.phaseEndsAt, durationMs: revealMs,
      choices: Object.fromEntries(this.choices),
      guess: this.guessSummary(), reactions: { ...this.reactions }
    });
    // lock ပြီးမှ ထိန်းထားသော chat ကို ကစားသူများထံ ပို့သည်
    if (this.heldChat.length) {
      for (const id of this.seats) {
        const c = this.clients.get(id);
        if (c) this._emit(c, { type: "chatBatch", messages: this.heldChat });
      }
      this.heldChat = [];
    }
    this.broadcastState();
    this._botChatMaybe();
    this._timer("phase", () => {
      if (this.alive.size <= 1) this._finishMatch();
      else this._nextRound();
    }, revealMs);
  }
  _finishMatch() {
    this.phase = "champion";
    this.duel = false;
    this.phaseEndsAt = this.now() + CFG.championMs;
    const winnerId = [...this.alive][0] || null;
    this.championId = winnerId;
    const winner = winnerId ? this.clients.get(winnerId) : null;
    if (winner && !winner.bot) this.cooldown.set(winner.token, 2);
    if (winner && winner.bot) { // bot champion: ဆုမပေး၊ လူတွေကို ဝင်ကြေးပြန်ပေး (offline ဆိုလည်း သိမ်းထားပေး)
      for (const id of this.seats) {
        const c = this.clients.get(id);
        if (!c || c.bot || !c.entryPaid) continue;
        c.entryPaid = false;
        if (c.connected) this._emit(c, { type: "refund", amount: CFG.entryFee, reason: "botChampion" });
        else this._queueRefund(c.token, CFG.entryFee, "botChampion");
      }
    }
    if (winner && !winner.bot && !winner.connected) {
      /* ချန်ပီယံ offline ဖြစ်နေရင် ဆုကို နောက်ပြန်ဝင်ချိန် ပေးရန် သိမ်းထားသည် */
      this._queueRefund(winner.token, this.prize, "championPrize");
    }
    this._broadcast({
      type: "champion", matchId: this.matchId,
      winnerId, winnerName: winner ? winner.name : null,
      winnerChar: winner ? winner.char : null, winnerBot: !!(winner && winner.bot), prize: winner && winner.bot ? 0 : this.prize, rounds: this.round
    });
    this.broadcastState();
    this._timer("phase", () => this._rotateQueue(), CFG.championMs);
  }
  _rotateQueue() {
    // ကစားခဲ့သူများ queue နောက်ဆုံးသို့ (champion အပါအဝင်၊ cooldown ဖြင့် ကျော်သွားမည်)
    for (const id of this.seats) {
      const c = this.clients.get(id);
      if (c && c.bot) { this.clients.delete(id); continue; }
      if (c && c.connected) { c.role = "queue"; c.ready = false; c.eliminatedRound = null; c.entryPaid = false; this.queue.push(id); }
      else if (c) { c.role = "spectator"; c.ready = false; c.eliminatedRound = null; c.entryPaid = false; }
    }
    this.seats = [];
    this.alive.clear();
    this.duel = false;
    this.current = null;
    this.round = 0;
    this.prize = 0;
    this.phase = "idle";
    this.phaseEndsAt = null;
    this._fillSeats();
    this._scheduleBotFill();
    this.broadcastState();
  }

  /* ---------- spectator interactions ---------- */
  guess(c, side) {
    if (this.phase !== "question") return;
    if (this._isActive(c)) return; // ကစားနေဆဲသူ ခန့်မှန်းခွင့် မရှိ
    if (side !== 0 && side !== 1) return;
    this.guesses.set(c.id, side);
    this._emit(c, { type: "myGuess", side });
    const t = this.now();
    if (t - this.lastGuessBroadcast >= CFG.guessBroadcastMs) {
      this.lastGuessBroadcast = t;
      this._broadcastSpectators({ type: "guess", ...this.guessSummary() });
    }
  }
  chat(c, text) {
    if (this.phase === "question" && this._isActive(c)) {
      this._emit(c, { type: "error", code: "activeChat", message: "ကစားနေဆဲမှာ chat ပို့လို့ မရပါ" });
      return false;
    }
    const t = this.now();
    if (t - c.lastChatAt < CFG.chatSlowMs) {
      this._emit(c, { type: "error", code: "slowmode", message: "၃ စက္ကန့်တစ်စောင်သာ ပို့နိုင်ပါတယ်" });
      return false;
    }
    const clean = cleanChat(text);
    if (!clean) return false;
    c.lastChatAt = t;
    const msg = { type: "chat", from: c.name, char: c.char, text: clean, ts: t };
    this.chatLog.push(msg);
    if (this.chatLog.length > CFG.chatKeep) this.chatLog.shift();
    for (const other of this._all()) {
      if (this._isActive(other) && this.phase === "question") continue; // anti-cheat
      this._emit(other, msg);
    }
    if (this.phase === "question") this.heldChat.push(msg);
    return true;
  }
  react(c, kind) {
    if (!Object.prototype.hasOwnProperty.call(this.reactions, kind)) return;
    const nowMs = this.now();
    if (nowMs - (c.lastReactAt || 0) < 300) return;
    c.lastReactAt = nowMs;
    this.reactions[kind]++;
    const t = this.now();
    if (t - this.lastReactBroadcast >= CFG.reactBroadcastMs) {
      this.lastReactBroadcast = t;
      this._broadcastSpectators({ type: "reactions", counts: { ...this.reactions } });
    }
  }
  _broadcast(msg) { for (const c of this._all()) this._emit(c, msg); }
  _broadcastSpectators(msg) {
    for (const c of this._all()) if (!this._isActive(c)) this._emit(c, msg);
  }

  /* ---------- message router ---------- */
  handle(conn, msg) {
    if (!msg || typeof msg.type !== "string") return null;
    if (msg.type === "join") return this.join(conn, msg);
    const c = this.clients.get(conn.clientId);
    if (!c) return null;
    switch (msg.type) {
      case "ready": this.ready(c); break;
      case "choose": this.choose(c, msg.side); break;
      case "guess": this.guess(c, msg.side); break;
      case "chat": this.chat(c, msg.text); break;
      case "react": this.react(c, msg.kind); break;
      case "leave": this.leave(c); break;
      case "ping": this._emit(c, { type: "pong", ts: this.now() }); break;
    }
    return c;
  }
}
