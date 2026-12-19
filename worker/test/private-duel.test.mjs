// v27 private room + live 1v1 duel tests
import { test } from "node:test";
import assert from "node:assert/strict";
import { RoomGame, CFG } from "../src/game.js";

function harness(cfg = {}, opts = {}) {
  let now = 2000000, timers = [], tid = 0;
  let seed = 999; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const game = new RoomGame({ bots: true, now: () => now, random: rnd,
    schedule: (fn, ms) => { const id = ++tid; timers.push({ id, at: now + ms, fn }); return id; },
    cancel: id => { timers = timers.filter(t => t.id !== id); },
    send: (client, msg) => { (client.conn.inbox ||= []).push(msg); } });
  if (cfg.code) game.configureRoom(cfg);
  const advance = ms => { const target = now + ms;
    for (;;) { const due = timers.filter(t => t.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) break; now = due.at; timers = timers.filter(t => t.id !== due.id); due.fn(); }
    now = target; };
  const join = (name, extra = {}) => { const conn = { inbox: [] };
    const c = game.handle(conn, { type: "join", name, char: "taikpon", token: "tok-" + name, ...extra });
    return { conn, c, inbox: conn.inbox }; };
  const last = (p, type) => [...p.inbox].reverse().find(m => m.type === type);
  return { game, advance, join, last };
}

test("private survival: host waits, starts with 2 real + no bots, no entry/prize", () => {
  const h = harness({ code: "ROOM42", mode: "survival", bots: false });
  const a = h.join("Host"), b = h.join("Friend");
  assert.equal(h.game.phase, "idle"); // no auto-start
  assert.equal(h.last(a, "welcome").room.isHost, true);
  assert.equal(h.last(b, "welcome").room.isHost, false);
  // non-host cannot start
  h.game.handle(b.conn, { type: "startPrivate" });
  assert.equal(h.game.phase, "idle");
  h.game.handle(a.conn, { type: "startPrivate" });
  assert.equal(h.game.phase, "lobby");
  assert.equal(h.game.seats.length, 2);
  assert.equal(h.last(a, "entry"), undefined);
  assert.equal(h.game.stateFor(a.c).entryFee, 0);
  assert.equal(h.game.stateFor(a.c).prize, 0);
  h.advance(CFG.lobbyMs);
  assert.equal(h.game.phase, "question");
  const correct = h.game.current.correct;
  h.game.handle(a.conn, { type: "choose", side: correct });
  h.game.handle(b.conn, { type: "choose", side: 1 - correct });
  h.advance(10000 + CFG.duelRevealMs);
  assert.equal(h.game.phase, "champion");
  assert.equal(h.last(a, "champion").winnerId, a.c.id);
  assert.equal(h.last(a, "champion").prize, 0);
  // rotate: players stay in the private room for the next match
  h.advance(CFG.championMs);
  assert.equal(h.game.phase, "idle");
  assert.equal(h.game.seats.length, 2);
});

test("private survival: bots toggle fills to 10 on host start; spectator watches", () => {
  const h = harness({ code: "BOTS99", mode: "survival", bots: true });
  const a = h.join("Host");
  const spec = h.join("Watcher", { spectate: true });
  assert.equal(spec.c.role, "spectator");
  h.game.handle(a.conn, { type: "startPrivate" });
  assert.equal(h.game.phase, "lobby");
  assert.equal(h.game.seats.length, 10);
  assert.ok(h.game.seats.some(id => h.game.clients.get(id).bot));
});

test("private: host can toggle bots off; start blocked with 1 real and no bots", () => {
  const h = harness({ code: "TOGL01", mode: "survival", bots: true });
  const a = h.join("Host");
  h.game.handle(a.conn, { type: "setBots", on: false });
  assert.equal(h.game.room.botsFill, false);
  h.game.handle(a.conn, { type: "startPrivate" });
  assert.equal(h.game.phase, "idle");
  assert.equal(h.last(a, "error").code, "needPlayers");
});

test("duel 1v1: 10 questions, 4 choices, speed scoring, both-answer locks early", () => {
  const h = harness({ code: "DUEL01", mode: "duel", bots: false });
  const a = h.join("A"), b = h.join("B");
  const spec = h.join("Watcher", { spectate: true });
  h.game.handle(a.conn, { type: "startPrivate" });
  assert.equal(h.game.phase, "lobby");
  h.advance(CFG.lobbyMs);
  for (let round = 1; round <= CFG.duelRounds; round++) {
    assert.equal(h.game.phase, "question", "round " + round);
    const q = h.last(a, "question");
    assert.equal(q.choices.length, 4);
    assert.equal("correct" in q, false);
    const correct = h.game.current.correct;
    h.advance(1000); // A answers fast + correct
    h.game.handle(a.conn, { type: "choose", side: correct });
    // B must not learn A's choice, only that A answered
    const note = h.last(b, "duelAnswered");
    assert.ok(note && !("side" in note) && !("choice" in note));
    h.advance(4000); // B slower, wrong
    const wrong = [0, 1, 2, 3].find(x => x !== correct);
    h.game.handle(b.conn, { type: "choose", side: wrong });
    assert.equal(h.game.phase, "reveal"); // locked early, timer not needed
    const rv = h.last(a, "reveal");
    assert.equal(rv.correct, correct);
    assert.ok(rv.gained[a.c.id] > 100 && rv.gained[a.c.id] <= 150);
    assert.equal(rv.gained[b.c.id], 0);
    h.advance(CFG.duel1v1RevealMs);
  }
  assert.equal(h.game.phase, "champion");
  const champ = h.last(a, "champion");
  assert.equal(champ.winnerId, a.c.id);
  assert.equal(champ.mode, "duel");
  assert.ok(champ.scores[a.c.id] > champ.scores[b.c.id]);
  assert.equal(spec.c.role, "spectator");
});

test("duel: first answer locks, timeout reveals, draw on equal scores", () => {
  const h = harness({ code: "DUEL02", mode: "duel", bots: false });
  const a = h.join("A"), b = h.join("B");
  h.game.handle(a.conn, { type: "startPrivate" });
  h.advance(CFG.lobbyMs);
  for (let round = 1; round <= CFG.duelRounds; round++) {
    const correct = h.game.current.correct;
    const wrong = [0, 1, 2, 3].find(x => x !== correct);
    h.game.handle(a.conn, { type: "choose", side: wrong });
    h.game.handle(a.conn, { type: "choose", side: correct }); // ignored: locked
    assert.equal(h.game.choices.get(a.c.id), wrong);
    h.advance(CFG.duelQuestionMs); // B never answers -> timeout lock
    assert.equal(h.game.phase, "reveal");
    h.advance(CFG.duel1v1RevealMs);
  }
  assert.equal(h.game.phase, "champion");
  assert.equal(h.last(a, "champion").draw, true);
  assert.equal(h.last(a, "champion").winnerId, null);
});

test("duel vs bot: botsFill gives an opponent", () => {
  const h = harness({ code: "DUEL03", mode: "duel", bots: true });
  const a = h.join("Solo");
  h.game.handle(a.conn, { type: "startPrivate" });
  assert.equal(h.game.seats.length, 2);
  h.advance(CFG.lobbyMs);
  assert.equal(h.game.phase, "question");
  h.advance(CFG.duelQuestionMs + CFG.duel1v1RevealMs);
  assert.ok(["question", "reveal", "champion"].includes(h.game.phase));
});
