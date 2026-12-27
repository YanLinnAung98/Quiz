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
  botFillWaitMs: 10000, // လူစောင့်ပြီး bot ဖြည့်ချိန်
  duelRounds: 10,       // v27 live 1v1: မေးခွန်း ၁၀ ခု
  duelQuestionMs: 10000,
  duel1v1RevealMs: 3000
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
    this.onMatchResult = opts.onMatchResult || null; /* v30 server stats */
    this.onPrize = opts.onPrize || null; /* v36 server-credited live prize */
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
    /* v27 private room / live 1v1 — same RoomGame, separate DO instance
       per room code (index.js routes /ws?room=CODE). Public main room
       keeps the original auto queue/ready/bot-fill behaviour. */
    this.room = { code: null, private: false, mode: "survival",
      botsFill: true, hostToken: null, hostId: null, configured: false };
    this.scores = new Map();      // duel: id -> points
    this.answerAt = new Map();    // duel: id -> answered timestamp
    this.lastGained = {};         // duel reveal: id -> points gained
  }
  configureRoom(cfg = {}) {
    if (this.room.configured) return this.room; // first connection locks mode
    const code = String(cfg.code || "").toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) return this.room;
    this.room = { code, private: true,
      mode: cfg.mode === "duel" ? "duel" : "survival",
      botsFill: cfg.bots !== false && cfg.bots !== "0" && cfg.bots !== 0,
      hostToken: null, hostId: null, configured: true };
    return this.room;
  }
  isPrivate() { return !!this.room.private; }
  isDuel() { return this.room.mode === "duel"; }
  minPlayers() { return this.isPrivate() ? 2 : CFG.minPlayers; }
  maxPlayers() { return this.isDuel() ? 2 : CFG.maxPlayers; }
  entryFee() { return this.isPrivate() ? 0 : CFG.entryFee; }
  _isHost(c) { return this.isPrivate() && c && this.room.hostToken && c.token === this.room.hostToken; }
  _assignHost(c) {
    if (!this.isPrivate() || !c || c.bot) return;
    if (!this.room.hostToken) { this.room.hostToken = c.token; this.room.hostId = c.id; }
    else if (c.token === this.room.hostToken) this.room.hostId = c.id;
  }
  _transferHost() {
    if (!this.isPrivate()) return;
    const host = this.seats.map(id => this.clients.get(id)).find(c => c && !c.bot && c.connected)
      || this._all().find(c => c && !c.bot && c.connected && c.role !== "spectator");
    if (host) { this.room.hostToken = host.token; this.room.hostId = host.id; }
    else { this.room.hostToken = null; this.room.hostId = null; }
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

  _accountOf(msg) {
    const a = msg && msg.account;
    if (!a || typeof a !== "object") return null;
    const name = String(a.name || "").replace(/\s+/g, " ").trim().slice(0, 24);
    const token = String(a.token || "");
    if (!name || token.length < 32 || token.length > 128) return null;
    return { name, token };
  }
  _avatarOf(msg) {
    const a = msg && msg.avatar;
    if (!a || typeof a !== "object") return null;
    const name = String(a.name || "").replace(/\s+/g, " ").trim().slice(0, 24);
    const v = Math.floor(Number(a.v) || 0);
    if (!name || v <= 0 || /[<>"'`\\]/.test(name)) return null;
    return { name, v };
  }
  publicPlayers(revealChoices) {
    return this.seats.map((id, i) => {
      const c = this.clients.get(id);
      if (!c) return null;
      const p = {
        id: c.id, seat: i + 1, name: c.name, char: c.char, cosmetic: c.cosmetic || null,
        avatarName: c.avatar ? c.avatar.name : null,
        avatarVersion: c.avatar ? c.avatar.v : 0,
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
      entryFee: this.entryFee(),
      prize: this.isPrivate() ? 0
        : (this.phase === "champion" && this.championId && (this.clients.get(this.championId) || {}).bot)
        ? 0 : this.prize || CFG.prizePerPlayer * Math.max(this.seats.length, CFG.minPlayers),
      minPlayers: this.minPlayers(), maxPlayers: this.maxPlayers(),
      room: { code: this.room.code, private: this.isPrivate(), mode: this.room.mode,
        botsFill: this.room.botsFill, hostId: this.room.hostId, isHost: this._isHost(c) },
      scores: this.isDuel() ? Object.fromEntries(this.scores) : null,
      totalRounds: this.isDuel() ? CFG.duelRounds : null,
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
        aliveCount: this.alive.size, duel: !!this.duel,
        mode: this.room.mode, totalRounds: this.isDuel() ? CFG.duelRounds : null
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
        if ("avatar" in msg) old.avatar = this._avatarOf(msg);
        if ("account" in msg) old.account = this._accountOf(msg);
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
        this._assignHost(old);
        this._emit(old, { type: "welcome", id: old.id, token: old.token, role: old.role, reconnected: true,
          room: { code: this.room.code, private: this.isPrivate(), mode: this.room.mode, isHost: this._isHost(old) } });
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
      && this.queue.length === 0 && this.seats.length < this.maxPlayers()
      && (this.isPrivate() || !(this.cooldown.get(msg.token) > 0));
    if (!canSeat && nonPlayers >= CFG.maxSpectators) {
      this.send({ conn }, { type: "roomFull", message: "အခန်းပြည့်နေပါပြီ — ခဏနေမှ ပြန်ဝင်ကြည့်ပါ" });
      return null;
    }
    const c = {
      id: "c" + (++seq), conn, connected: true,
      name: String(msg.name || "").trim().slice(0, 24) || "ဧည့်သည်",
      char: BOT_CHARS.includes(msg.char) ? msg.char : "taikpon",
      cosmetic: msg.cosmetic && /^p\df\db\d$/.test(String(msg.cosmetic)) ? String(msg.cosmetic) : null,
      avatar: this._avatarOf(msg), account: this._accountOf(msg),
      token: msg.token || ("t" + (++seq) + "-" + Math.floor(this.random() * 1e9)),
      role: "spectator", ready: false, lastChatAt: 0, eliminatedRound: null
    };
    conn.clientId = c.id;
    this.clients.set(c.id, c);
    this.byToken.set(c.token, c.id);
    if (canSeat) { c.role = "player"; this.seats.push(c.id); }
    else if (wantPlay) { c.role = "queue"; this.queue.push(c.id); }
    if (wantPlay) this._assignHost(c);
    this._emit(c, { type: "welcome", id: c.id, token: c.token, role: c.role,
      room: { code: this.room.code, private: this.isPrivate(), mode: this.room.mode, isHost: this._isHost(c) } });
    this._flushRefund(c);
    this._emit(c, this.stateFor(c));
    this._maybeStartReady();
    this._scheduleBotFill();
    this.broadcastState();
    return c;
  }
  _trySeat(c) {
    if (!["idle", "ready"].includes(this.phase)) { c.role = "queue"; if (!this.queue.includes(c.id)) this.queue.push(c.id); return; }
    if (this.queue.length === 0 && this.seats.length < this.maxPlayers()
        && (this.isPrivate() || !(this.cooldown.get(c.token) > 0))) {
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
      if (this.entryFee() > 0) this._emit(c, { type: "entry", matchId: this.matchId, amount: this.entryFee(), prize: this.prize });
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
    /* v31: stale socket (duplicate tab took over the seat) must not
       disconnect the live connection. */
    if (c.conn && c.conn !== conn) return;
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
      if (c.entryPaid && this.entryFee() > 0) this._queueRefund(c.token, this.entryFee(), "disconnect");
      c.entryPaid = false;
      this._broadcast({ type: "eliminated", id: c.id, name: c.name, reason: "disconnect" });
      if (this.isDuel() && this.alive.size <= 1) { this._clear("phase"); this._finishMatch(); }
      else if (this.phase === "question" && this.alive.size <= 1) this._lockRound();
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
      if (this.isDuel() && this.alive.size <= 1) { this._clear("phase"); this._finishMatch(); }
      else if (this.phase === "question" && this.alive.size <= 1) this._lockRound();
    }
    c.role = "spectator"; c.ready = false;
    if (this._isHost(c) && ["idle", "ready"].includes(this.phase)) this._transferHost();
    this.broadcastState();
  }
  /* v27 host controls (private room only) */
  setBots(c, on) {
    if (!this._isHost(c) || !["idle", "ready"].includes(this.phase)) return false;
    this.room.botsFill = !!on;
    this.broadcastState();
    return true;
  }
  startPrivate(c) {
    if (!this.isPrivate() || !this._isHost(c)) return false;
    if (!["idle", "ready", "champion"].includes(this.phase)) return false;
    if (this.phase === "champion") this._rotateQueue();
    const real = this._realSeats().length;
    const total = this.room.botsFill ? this.maxPlayers() : this.seats.length;
    if (real < 1 || total < this.minPlayers()) {
      this._emit(c, { type: "error", code: "needPlayers",
        message: this.isDuel() ? "ပြိုင်ဘက် စောင့်နေပါတယ် — code/link ပို့ပေးပါ"
          : "အနည်းဆုံး ၂ ယောက် လိုပါတယ် (သို့မဟုတ် bot ဖြည့် ဖွင့်ပါ)" });
      return false;
    }
    this._clear("phase"); this._clear("botfill");
    this._startLobby();
    return true;
  }

  /* ---------- match forming ---------- */
  _fillSeats() {
    if (!["idle", "ready"].includes(this.phase)) return;
    while (this.seats.length < this.maxPlayers() && this.queue.length) {
      const id = this.queue[0];
      const c = this.clients.get(id);
      if (!c || !c.connected) { this.queue.shift(); if (c) c.role = "spectator"; continue; }
      if (!this.isPrivate() && this.cooldown.get(c.token) > 0) {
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
    if (this.isPrivate()) return; // private: host starts, bots fill then
    if (!this.botsEnabled) return;
    if (!["idle","ready"].includes(this.phase)) return;
    if (this._realSeats().length === 0 || this.seats.length >= this.maxPlayers()) return;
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
    while (this.seats.length < this.maxPlayers()) {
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
    if (this.isPrivate()) return; // host presses start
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
    if (this.botsEnabled && this.seats.length < this.maxPlayers()) this._fillBots();
    if (this.seats.length >= this.minPlayers()) this._startLobby();
    else {
      this.phase = "idle"; this.phaseEndsAt = null;
      this._fillSeats();
      this.broadcastState();
    }
  }
  ready(c) {
    if (c.role !== "player") return;
    if (this.isPrivate()) { c.ready = true; this.broadcastState(); return; }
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
    const wantBots = this.isPrivate() ? this.room.botsFill : this.botsEnabled;
    if (wantBots && this.seats.length < this.maxPlayers() && this._realSeats().length > 0) this._fillBotsSilent();
    this.phase = "lobby";
    this.matchId++;
    this.round = 0;
    this.duel = false;
    this.usedQ.clear();
    this.championId = null;
    this.alive = new Set(this.seats);
    for (const id of this.seats) { const c = this.clients.get(id); if (c) { c.eliminatedRound = null; c.ready = true; } }
    this.prize = this.isPrivate() ? 0 : CFG.prizePerPlayer * this.seats.length;
    this.scores = new Map(this.seats.map(id => [id, 0]));
    this.answerAt.clear(); this.lastGained = {};
    this.phaseEndsAt = this.now() + CFG.lobbyMs;
    // champion cooldown လျော့ (ပွဲအသစ် စတိုင်း)
    for (const [tok, n] of this.cooldown) { if (n > 0) this.cooldown.set(tok, n - 1); }
    for (const id of this.seats) {
      const c = this.clients.get(id);
      if (!c || c.bot) continue;
      c.entryPaid = !!c.connected;
      if (c.connected) if (this.entryFee() > 0) this._emit(c, { type: "entry", matchId: this.matchId, amount: this.entryFee(), prize: this.prize });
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
  _pickDuelQuestion() {
    let candidates = this.questions.filter(q => !this.usedQ.has(q.id));
    if (!candidates.length) { this.usedQ.clear(); candidates = this.questions.slice(); }
    const q = candidates[Math.floor(this.random() * candidates.length)];
    this.usedQ.add(q.id);
    const choices = [q.correct, ...q.wrong.slice(0, 3)];
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    return { qid: q.id, q: q.q, choices, correct: choices.indexOf(q.correct),
      category: q.category, difficulty: q.difficulty, explanation: q.explanation };
  }
  _nextRound() {
    if (this.isDuel()) return this._nextDuelRound();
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
  _nextDuelRound() {
    if (this.round >= CFG.duelRounds) { this._finishMatch(); return; }
    this.round++;
    this.phase = "question";
    this.choices.clear(); this.answerAt.clear(); this.guesses.clear();
    this.heldChat = [];
    this.reactions = { clap: 0, heart: 0, wow: 0, laugh: 0 };
    this.duel = true;
    const durationMs = CFG.duelQuestionMs;
    this.current = { ...this._pickDuelQuestion(), durationMs, endsAt: this.now() + durationMs };
    this.phaseEndsAt = this.current.endsAt;
    this._broadcast({
      type: "question", mode: "duel", round: this.round, totalRounds: CFG.duelRounds,
      q: this.current.q, choices: this.current.choices,
      category: this.current.category, difficulty: this.current.difficulty,
      endsAt: this.current.endsAt, durationMs, aliveCount: this.alive.size,
      duel: true, scores: Object.fromEntries(this.scores)
    });
    this._timer("phase", () => this._lockRound(), durationMs);
    this.broadcastState();
    this._scheduleBotAnswers(durationMs);
  }
  _lockDuelRound() {
    this._clear("phase");
    this.phase = "reveal";
    this.phaseEndsAt = this.now() + CFG.duel1v1RevealMs;
    const correct = this.current.correct;
    this.lastGained = {};
    for (const id of this.seats) {
      let gained = 0;
      if (this.choices.get(id) === correct) {
        const remain = Math.max(0, this.current.endsAt - (this.answerAt.get(id) || this.current.endsAt));
        gained = 100 + Math.round(50 * remain / this.current.durationMs);
      }
      this.lastGained[id] = gained;
      this.scores.set(id, (this.scores.get(id) || 0) + gained);
    }
    this._broadcast({
      type: "reveal", mode: "duel", round: this.round, totalRounds: CFG.duelRounds,
      correct, explanation: this.current.explanation,
      eliminated: [], alive: [...this.alive], aliveCount: this.alive.size,
      revive: false, duel: true, endsAt: this.phaseEndsAt, durationMs: CFG.duel1v1RevealMs,
      choices: Object.fromEntries(this.choices),
      scores: Object.fromEntries(this.scores), gained: { ...this.lastGained },
      guess: this.guessSummary(), reactions: { ...this.reactions }
    });
    if (this.heldChat.length) {
      for (const id of this.seats) {
        const c = this.clients.get(id);
        if (c) this._emit(c, { type: "chatBatch", messages: this.heldChat });
      }
      this.heldChat = [];
    }
    this.broadcastState();
    this._timer("phase", () => {
      if (this.round >= CFG.duelRounds) this._finishMatch();
      else this._nextDuelRound();
    }, CFG.duel1v1RevealMs);
  }
  _scheduleBotAnswers(durationMs) {
    for (const id of [...this.alive]) {
      const c = this.clients.get(id);
      if (!c || !c.bot) continue;
      const delay = 1200 + this.random() * Math.max(1000, durationMs - 3000);
      this._timer("botans-" + id, () => {
        if (this.phase !== "question" || !this.alive.has(id)) return;
        const correct = this.current.correct;
        if (this.isDuel()) {
          const wrongs = [0, 1, 2, 3].filter(x => x !== correct);
          const side = this.random() < c.skill ? correct
            : wrongs[Math.floor(this.random() * wrongs.length)];
          this.choose(c, side);
          return;
        }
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
    if (this.phaseEndsAt && this.now() > this.phaseEndsAt) return;
    if (this.isDuel()) {
      if (![0, 1, 2, 3].includes(side)) return;
      if (this.choices.has(c.id)) return; // first answer locks (speed duel)
      this.choices.set(c.id, side);
      this.answerAt.set(c.id, this.now());
      this._emit(c, { type: "myChoice", side, round: this.round });
      /* opponent/spectators learn only THAT they answered, never what */
      this._broadcast({ type: "duelAnswered", id: c.id, round: this.round,
        answered: [...this.choices.keys()] });
      if (this.seats.every(id => this.choices.has(id))) this._lockRound();
      return;
    }
    if (side !== 0 && side !== 1) return;
    if (this.choices.get(c.id) === side) return; // no-op tap: no broadcast flood
    this.choices.set(c.id, side); // lock မတိုင်ခင် ပြောင်းနိုင်သည်
    this._emit(c, { type: "myChoice", side, round: this.round });
    // ဘက်ရွေးမှု position ကို အားလုံးမြင်ရသည် (chat/guess/အဖြေသာ ဝှက်ထားသည်)
    this._broadcast({ type: "positions", choices: Object.fromEntries(this.choices) });
  }
  _lockRound() {
    if (this.phase !== "question") return;
    if (this.isDuel()) return this._lockDuelRound();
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
    if (this.phase === "champion") return; /* duplicate finish guard */
    this.phase = "champion";
    this.duel = false;
    this.phaseEndsAt = this.now() + CFG.championMs;
    let winnerId = [...this.alive][0] || null;
    let draw = false;
    if (this.isDuel()) {
      const pool = this.alive.size === 1 ? [...this.alive] : [...this.seats];
      const ranked = pool.sort((a, b) =>
        (this.scores.get(b) || 0) - (this.scores.get(a) || 0));
      if (pool.length >= 2 && ranked.length >= 2 &&
          (this.scores.get(ranked[0]) || 0) === (this.scores.get(ranked[1]) || 0)) {
        draw = true; winnerId = null;
      } else winnerId = ranked[0] || null;
    }
    this.championId = winnerId;
    const winner = winnerId ? this.clients.get(winnerId) : null;
    if (winner && !winner.bot && !this.isPrivate()) this.cooldown.set(winner.token, 2);
    if (winner && winner.bot) { // bot champion: ဆုမပေး၊ လူတွေကို ဝင်ကြေးပြန်ပေး (offline ဆိုလည်း သိမ်းထားပေး)
      for (const id of this.seats) {
        const c = this.clients.get(id);
        if (!c || c.bot || !c.entryPaid) continue;
        c.entryPaid = false;
        if (c.connected) this._emit(c, { type: "refund", amount: CFG.entryFee, reason: "botChampion" });
        else this._queueRefund(c.token, CFG.entryFee, "botChampion");
      }
    }
    /* v36: an account winner's prize is credited server-side
       (idempotent ref, token-verified in the account DO), online or
       offline — no client refund queue needed for them. Guests keep
       the old client-side prize/refund path. */
    const prizeServerCredited = !!(winner && !winner.bot && winner.account &&
      !this.isPrivate() && this.prize > 0);
    if (prizeServerCredited && this.onPrize) {
      try { this.onPrize({ name: winner.account.name,
        token: winner.account.token, amount: this.prize,
        ref: "live-prize:" + this.matchId }); } catch (e) {}
    }
    if (winner && !winner.bot && !winner.connected && !prizeServerCredited) {
      /* ချန်ပီယံ offline ဖြစ်နေရင် ဆုကို နောက်ပြန်ဝင်ချိန် ပေးရန် သိမ်းထားသည် */
      this._queueRefund(winner.token, this.prize, "championPrize");
    }
    /* v30: server-recorded duel/private stats (account players only,
       bots excluded; index.js verifies each session in account DO) */
    if (this.onMatchResult && (this.isDuel() || this.isPrivate())) {
      const participants = this.seats.map(id => this.clients.get(id))
        .filter(c => c && !c.bot && c.account)
        .map(c => ({ name: c.account.name, token: c.account.token,
          outcome: draw ? "draw" : (c.id === winnerId ? "win" : "lose") }));
      if (participants.length) {
        try { this.onMatchResult({
          ref: "match:" + (this.room.code || "main") + ":" + this.matchId + ":" + this.room.mode,
          mode: this.room.mode, private: this.isPrivate(), draw, participants }); }
        catch (e) { /* stats are best-effort, never break the match */ }
      }
    }
    this._broadcast({
      type: "champion", matchId: this.matchId,
      winnerId, winnerName: winner ? winner.name : null,
      winnerChar: winner ? winner.char : null, winnerBot: !!(winner && winner.bot),
      prize: this.isPrivate() ? 0 : (winner && winner.bot ? 0 : this.prize),
      prizeServerCredited,
      rounds: this.round, mode: this.room.mode, draw,
      scores: this.isDuel() ? Object.fromEntries(this.scores) : null
    });
    this.broadcastState();
    this._timer("phase", () => this._rotateQueue(), CFG.championMs);
  }
  _rotateQueue() {
    if (this.isPrivate()) {
      /* private room: players stay seated, host can start the next match;
         queued friends take free seats, bots are removed */
      this._removeBots();
      for (const id of this.seats) {
        const c = this.clients.get(id);
        if (c) { c.ready = false; c.eliminatedRound = null; c.entryPaid = false;
          if (!c.connected) c.role = "spectator"; }
      }
      this.seats = this.seats.filter(id => {
        const c = this.clients.get(id); return c && c.connected;
      });
      this.alive.clear(); this.duel = false; this.current = null;
      this.round = 0; this.prize = 0; this.phase = "idle"; this.phaseEndsAt = null;
      this.scores.clear(); this.choices.clear(); this.answerAt.clear();
      this._fillSeats();
      const host = this.clients.get(this.room.hostId);
      if (!host || !host.connected) this._transferHost();
      this.broadcastState();
      return;
    }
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
    if (this.isDuel()) return;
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
    const msg = { type: "chat", from: c.name, char: c.char, text: clean, ts: t,
      bot: !!c.bot, account: !!c.account,
      avatarName: c.avatar ? c.avatar.name : null,
      avatarVersion: c.avatar ? c.avatar.v : 0 };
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
    /* v31: per-connection flood cap (60 msgs / 10s; chat has its own
       slow-mode). Bots call methods directly, not via handle(). */
    const nowMs = this.now();
    conn._rl = (conn._rl || []).filter(at => at > nowMs - 10000);
    if (conn._rl.length >= 60) return null;
    conn._rl.push(nowMs);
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
      case "startPrivate": this.startPrivate(c); break;
      case "setBots": this.setBots(c, msg.on); break;
      case "ping": this._emit(c, { type: "pong", ts: this.now() }); break;
    }
    return c;
  }
}
