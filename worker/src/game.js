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
  championMs: 9000,
  reconnectMs: 20000,
  chatSlowMs: 3000,
  chatMaxLen: 120,
  chatKeep: 30,
  guessBroadcastMs: 1000,
  reactBroadcastMs: 2000
};

const BAD_WORDS = ["fuck", "shit", "bitch", "asshole", "လီး", "စောက်ရူး", "မေလိုး", "ဖာသည်"];
export function cleanChat(text) {
  let t = String(text || "").replace(/\s+/g, " ").trim().slice(0, CFG.chatMaxLen);
  for (const w of BAD_WORDS) t = t.split(w).join("***");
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
    this.clients = new Map();      // id -> client {id,name,char,cosmetic,role,token,connected,...}
    this.byToken = new Map();      // token -> client id
    this.seats = [];               // player client ids (match forming / playing)
    this.queue = [];               // waiting client ids
    this.phase = "idle";           // idle|ready|lobby|question|reveal|champion
    this.round = 0;
    this.matchId = 0;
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
  }

  /* ---------- helpers ---------- */
  _timer(name, fn, ms) { this._clear(name); this.timers[name] = this.schedule(fn, ms); }
  _clear(name) { if (this.timers[name] != null) { this.cancel(this.timers[name]); delete this.timers[name]; } }
  _emit(client, msg) { if (client && client.connected) this.send(client, msg); }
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
        ready: !!c.ready, alive: this.alive.has(c.id) || ["idle", "ready", "lobby"].includes(this.phase),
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
      entryFee: CFG.entryFee, prize: this.prize || CFG.prizePerPlayer * Math.max(this.seats.length, CFG.minPlayers),
      minPlayers: CFG.minPlayers, maxPlayers: CFG.maxPlayers,
      aliveCount: this.alive.size,
      phaseEndsAt: this.phaseEndsAt || null,
      champion: this.championId ? (this.clients.get(this.championId) || {}).name || null : null,
      championId: this.championId
    };
    if (this.current && ["question", "reveal"].includes(this.phase)) {
      st.question = {
        round: this.round, q: this.current.q, choices: this.current.choices,
        category: this.current.category, difficulty: this.current.difficulty,
        endsAt: this.current.endsAt, durationMs: this.current.durationMs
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
    // reconnect with token
    if (msg.token && this.byToken.has(msg.token)) {
      const old = this.clients.get(this.byToken.get(msg.token));
      if (old && !old.connected) {
        old.connected = true; old.conn = conn; conn.clientId = old.id;
        this._clear("dc-" + old.id);
        this._emit(old, { type: "welcome", id: old.id, token: old.token, role: old.role, reconnected: true });
        this._flushRefund(old);
        this._emit(old, this.stateFor(old));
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
      name: String(msg.name || "ဧည့်သည်").slice(0, 24),
      char: String(msg.char || "taikpon").slice(0, 20),
      cosmetic: msg.cosmetic ? String(msg.cosmetic).slice(0, 30) : null,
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
    this.broadcastState();
    return c;
  }
  _flushRefund(c) {
    const amt = this.pendingRefunds.get(c.token);
    if (amt) { this.pendingRefunds.delete(c.token); this._emit(c, { type: "refund", amount: amt, reason: "disconnect" }); }
  }
  disconnect(conn) {
    const c = this.clients.get(conn.clientId);
    if (!c) return;
    c.connected = false;
    if (c.role === "spectator") { this.clients.delete(c.id); this.guesses.delete(c.id); this.broadcastState(); return; }
    if (c.role === "queue") {
      this.queue = this.queue.filter(id => id !== c.id);
      this.clients.delete(c.id); this.guesses.delete(c.id);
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
      // entry fee refund (Yan အတည်ပြုရန် အကြံပြုချက်)
      this.pendingRefunds.set(c.token, (this.pendingRefunds.get(c.token) || 0) + CFG.entryFee);
      this._broadcast({ type: "eliminated", id: c.id, name: c.name, reason: "disconnect" });
      if (this.phase === "question" && this.alive.size <= 1) this._lockRound();
      else if (this.alive.size === 1 && this.phase === "reveal") { /* reveal timer handles */ }
    } else {
      this.seats = this.seats.filter(id => id !== c.id);
    }
    this.clients.delete(c.id);
    this.guesses.delete(c.id);
    if (["idle", "ready"].includes(this.phase)) this._fillSeats();
    this.broadcastState();
  }
  leave(c) { // voluntary leave queue/seat before match
    if (c.role === "queue") this.queue = this.queue.filter(id => id !== c.id);
    if (c.role === "player" && ["idle", "ready"].includes(this.phase)) {
      this.seats = this.seats.filter(id => id !== c.id);
      this._fillSeats();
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
      if (!c || !c.connected) { this.queue.shift(); continue; }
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
  _maybeStartReady() {
    if (this.phase === "idle" && this.seats.length >= CFG.minPlayers) this._startReady();
  }
  _startReady() {
    this.phase = "ready";
    this.phaseEndsAt = this.now() + CFG.readyMs;
    for (const id of this.seats) { const c = this.clients.get(id); if (c) c.ready = false; }
    this._broadcast({ type: "readyCheck", endsAt: this.phaseEndsAt, seconds: CFG.readyMs / 1000 });
    this._timer("phase", () => this._readyTimeout(), CFG.readyMs);
    this.broadcastState();
  }
  _readyTimeout() {
    const readyIds = this.seats.filter(id => (this.clients.get(id) || {}).ready);
    const notReady = this.seats.filter(id => !readyIds.includes(id));
    for (const id of notReady) {
      const c = this.clients.get(id);
      if (c) { c.role = "queue"; c.ready = false; this.queue.push(id); }
    }
    this.seats = readyIds;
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
    this.phase = "lobby";
    this.matchId++;
    this.round = 0;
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
      this._emit(c, { type: "entry", matchId: this.matchId, amount: CFG.entryFee, prize: this.prize });
    }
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
    this.current = { ...this._pickQuestion(), durationMs, endsAt: this.now() + durationMs };
    this.phaseEndsAt = this.current.endsAt;
    // အဖြေမှန် မပါသော question message
    this._broadcast({
      type: "question", round: this.round, q: this.current.q, choices: this.current.choices,
      category: this.current.category, difficulty: this.current.difficulty,
      endsAt: this.current.endsAt, durationMs, aliveCount: this.alive.size
    });
    this._timer("phase", () => this._lockRound(), durationMs);
    this.broadcastState();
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
    this.phaseEndsAt = this.now() + CFG.revealMs;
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
      eliminated, alive: [...this.alive], revive,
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
    this._timer("phase", () => {
      if (this.alive.size <= 1) this._finishMatch();
      else this._nextRound();
    }, CFG.revealMs);
  }
  _finishMatch() {
    this.phase = "champion";
    this.phaseEndsAt = this.now() + CFG.championMs;
    const winnerId = [...this.alive][0] || null;
    this.championId = winnerId;
    const winner = winnerId ? this.clients.get(winnerId) : null;
    if (winner) this.cooldown.set(winner.token, 2); // champion နောက် ၂ ပွဲ စောင့်ရမည်
    this._broadcast({
      type: "champion", matchId: this.matchId,
      winnerId, winnerName: winner ? winner.name : null,
      winnerChar: winner ? winner.char : null, prize: this.prize, rounds: this.round
    });
    this.broadcastState();
    this._timer("phase", () => this._rotateQueue(), CFG.championMs);
  }
  _rotateQueue() {
    // ကစားခဲ့သူများ queue နောက်ဆုံးသို့ (champion အပါအဝင်၊ cooldown ဖြင့် ကျော်သွားမည်)
    for (const id of this.seats) {
      const c = this.clients.get(id);
      if (c && c.connected) { c.role = "queue"; c.ready = false; c.eliminatedRound = null; this.queue.push(id); }
    }
    this.seats = [];
    this.alive.clear();
    this.current = null;
    this.round = 0;
    this.prize = 0;
    this.phase = "idle";
    this.phaseEndsAt = null;
    this._fillSeats();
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
