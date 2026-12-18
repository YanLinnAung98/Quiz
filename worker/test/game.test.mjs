// ရှင်သန်ဉာဏ်စမ်း server logic unit tests — node --test worker/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { RoomGame, CFG, cleanChat, questionTimeMs } from "../src/game.js";

function harness(opts = {}) {
  let now = 1000000;
  let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let timers = [];
  let tid = 0;
  const game = new RoomGame({ bots: opts.bots === true,
    now: () => now,
    random: opts.bots ? rnd : () => 0.42,
    schedule: (fn, ms) => { const id = ++tid; timers.push({ id, at: now + ms, fn }); return id; },
    cancel: id => { timers = timers.filter(t => t.id !== id); },
    send: (client, msg) => { (client.conn.inbox ||= []).push(msg); }
  });
  const advance = ms => {
    const target = now + ms;
    for (;;) {
      const due = timers.filter(t => t.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      now = due.at;
      timers = timers.filter(t => t.id !== due.id);
      due.fn();
    }
    now = target;
  };
  const join = (name, extra = {}) => {
    const conn = { inbox: [] };
    const c = game.handle(conn, { type: "join", name, char: "taikpon", token: "tok-" + name, ...extra });
    return { conn, c, inbox: conn.inbox };
  };
  const last = (p, type) => [...p.inbox].reverse().find(m => m.type === type);
  return { game, advance, join, last, tick: ms => { now += ms; } };
}
function startMatch(h, n = 6) {
  const players = [];
  for (let i = 0; i < n; i++) players.push(h.join("P" + (i + 1)));
  assert.equal(h.game.phase, "ready");
  for (const p of players) h.game.handle(p.conn, { type: "ready" });
  assert.equal(h.game.phase, "lobby");
  h.advance(CFG.lobbyMs);
  assert.equal(h.game.phase, "question");
  return players;
}

test("queue -> ready -> lobby -> rounds -> elimination -> champion", () => {
  const h = harness();
  const players = startMatch(h, 6);
  // entry fee event + prize
  assert.equal(h.last(players[0], "entry").amount, 100);
  assert.equal(h.last(players[0], "entry").prize, 3000);
  // round 1: 3 correct, 3 wrong (correct side known from server state for test)
  const correct = h.game.current.correct;
  players.forEach((p, i) => h.game.handle(p.conn, { type: "choose", side: i < 3 ? correct : 1 - correct }));
  h.advance(questionTimeMs(1));
  assert.equal(h.game.phase, "reveal");
  assert.equal(h.game.alive.size, 3);
  const reveal = h.last(players[0], "reveal");
  assert.equal(reveal.correct, correct);
  assert.equal(reveal.eliminated.length, 3);
  h.advance(CFG.revealMs);
  assert.equal(h.game.phase, "question");
  assert.equal(h.game.round, 2);
  // round 2: 1 correct -> champion
  const c2 = h.game.current.correct;
  const alive = players.filter(p => h.game.alive.has(p.c.id));
  alive.forEach((p, i) => h.game.handle(p.conn, { type: "choose", side: i === 0 ? c2 : 1 - c2 }));
  h.advance(questionTimeMs(2) + CFG.revealMs);
  assert.equal(h.game.phase, "champion");
  const champ = h.last(players[0], "champion");
  assert.equal(champ.winnerId, alive[0].c.id);
  assert.equal(champ.prize, 3000);
});

test("all-wrong revive round: nobody eliminated", () => {
  const h = harness();
  const players = startMatch(h, 6);
  const correct = h.game.current.correct;
  players.forEach(p => h.game.handle(p.conn, { type: "choose", side: 1 - correct }));
  h.advance(questionTimeMs(1));
  assert.equal(h.game.alive.size, 6);
  assert.equal(h.last(players[0], "reveal").revive, true);
  h.advance(CFG.revealMs);
  assert.equal(h.game.phase, "question");
  assert.equal(h.game.round, 2);
});

test("anti-cheat: active players get no chat/guess/answer before lock", () => {
  const h = harness();
  const players = startMatch(h, 6);
  const spec = h.join("Watcher", { spectate: true });
  assert.equal(spec.c.role, "spectator");
  // question message must not contain correct answer
  const qmsg = h.last(players[0], "question");
  assert.equal("correct" in qmsg, false);
  // state for active player: no chat, no guess, no correct
  const st = h.game.stateFor(players[0].c);
  assert.equal("chat" in st, false);
  assert.equal("guess" in st, false);
  assert.equal("correct" in st.question, false);
  // spectator chat + guess during question
  players[0].inbox.length = 0;
  h.game.handle(spec.conn, { type: "chat", text: "ခ ဘက်က မှန်တယ်" });
  h.game.handle(spec.conn, { type: "guess", side: 1 });
  const leaked = players[0].inbox.filter(m => m.type === "chat" || m.type === "guess");
  assert.equal(leaked.length, 0);
  // spectator does receive chat + guess
  assert.ok(h.last(spec, "chat"));
  // after lock, held chat delivered to players
  const correct = h.game.current.correct;
  players.forEach((p, i) => h.game.handle(p.conn, { type: "choose", side: i < 3 ? correct : 1 - correct }));
  h.advance(questionTimeMs(1));
  const batch = h.last(players[0], "chatBatch");
  assert.ok(batch && batch.messages.length >= 1);
  assert.equal(h.last(players[0], "reveal").guess.total, 1);
});

test("chat slow-mode, length cap and profanity filter", () => {
  const h = harness();
  const a = h.join("A", { spectate: true });
  assert.equal(h.game.chat(a.c, "ပထမစာ"), true);
  assert.equal(h.game.chat(a.c, "ဒုတိယစာ"), false); // slow-mode
  assert.equal(h.last(a, "error").code, "slowmode");
  h.tick(CFG.chatSlowMs + 1);
  assert.equal(h.game.chat(a.c, "တတိယစာ"), true);
  assert.equal(cleanChat("x".repeat(200)).length, 120);
  assert.equal(cleanChat("fuck you"), "*** you");
});

test("queue position, spectator cap and room full", () => {
  const h = harness();
  const players = startMatch(h, 10);
  const q1 = h.join("Late1");
  assert.equal(q1.c.role, "queue");
  assert.equal(h.game.stateFor(q1.c).queuePos, 1);
  const q2 = h.join("Late2");
  assert.equal(h.game.stateFor(q2.c).queuePos, 2);
  for (let i = 0; i < CFG.maxSpectators - 2; i++) h.join("S" + i, { spectate: true });
  const overflow = { inbox: [] };
  const res = h.game.handle(overflow, { type: "join", name: "Overflow", spectate: true, token: "tok-overflow" });
  assert.equal(res, null);
  assert.equal(overflow.inbox[0].type, "roomFull");
});

test("ready timeout: non-ready go to queue, match starts with ready >=6", () => {
  const h = harness();
  const players = [];
  for (let i = 0; i < 8; i++) players.push(h.join("P" + i));
  assert.equal(h.game.phase, "ready");
  players.slice(0, 6).forEach(p => h.game.handle(p.conn, { type: "ready" }));
  assert.equal(h.game.phase, "ready"); // not all ready yet
  h.advance(CFG.readyMs);
  assert.equal(h.game.phase, "lobby");
  assert.equal(h.game.seats.length, 6);
  assert.equal(players[6].c.role, "queue");
});

test("disconnect grace: reconnect keeps seat; expiry eliminates + refunds", () => {
  const h = harness();
  const players = startMatch(h, 6);
  // disconnect + reconnect within grace
  h.game.disconnect(players[0].conn);
  const conn2 = { inbox: [] };
  const back = h.game.handle(conn2, { type: "join", name: "P1", token: "tok-P1" });
  assert.equal(back.id, players[0].c.id);
  assert.equal(h.last({ inbox: conn2.inbox }, "welcome").reconnected, true);
  players[0].conn = conn2;
  // disconnect another and let grace expire during question
  h.game.disconnect(players[1].conn);
  h.advance(CFG.reconnectMs);
  assert.equal(h.game.alive.has(players[1].c.id), false);
  assert.equal(h.game.pendingRefunds.get("tok-P2").amount, CFG.entryFee);
  // reconnect later -> refund flushed
  const conn3 = { inbox: [] };
  h.game.handle(conn3, { type: "join", name: "P2", token: "tok-P2" });
  assert.equal(conn3.inbox.find(m => m.type === "refund").amount, 100);
});

test("champion rotation: champion waits, queue fills next match", () => {
  const h = harness();
  const players = startMatch(h, 6);
  const waiting = [h.join("W1"), h.join("W2"), h.join("W3"), h.join("W4")];
  waiting.forEach(w => assert.equal(w.c.role, "queue"));
  // finish match quickly: one correct, rest wrong
  const correct = h.game.current.correct;
  players.forEach((p, i) => h.game.handle(p.conn, { type: "choose", side: i === 0 ? correct : 1 - correct }));
  h.advance(questionTimeMs(1) + CFG.revealMs);
  assert.equal(h.game.phase, "champion");
  const champId = players[0].c.id;
  h.advance(CFG.championMs);
  // next match forming: seats filled from queue, champion not seated (cooldown)
  assert.ok(["ready", "idle"].includes(h.game.phase));
  assert.equal(h.game.seats.includes(champId), false);
  assert.equal(h.game.seats.length, 9); // 4 waiting + 5 ex-players (champion waits in queue)
  assert.equal(h.game.phase, "ready");
});

test("timer shrink and side switching before lock", () => {
  assert.equal(questionTimeMs(1), 10000);
  assert.equal(questionTimeMs(10), 10000);
  assert.equal(questionTimeMs(11), 7000);
  assert.equal(questionTimeMs(14), 5000);
  const h = harness();
  const players = startMatch(h, 6);
  const correct = h.game.current.correct;
  h.game.handle(players[0].conn, { type: "choose", side: 1 - correct });
  h.game.handle(players[0].conn, { type: "choose", side: correct }); // switch
  players.slice(1).forEach(p => h.game.handle(p.conn, { type: "choose", side: 1 - correct }));
  h.advance(questionTimeMs(1));
  assert.deepEqual([...h.game.alive], [players[0].c.id]);
});

test("min players: match does not start below 6", () => {
  const h = harness();
  for (let i = 0; i < 5; i++) h.join("P" + i);
  assert.equal(h.game.phase, "idle");
  assert.equal(h.game.seats.length, 5);
});


test("bots fill to 10 after wait with 1 real player; match completes", () => {
  const h = harness({ bots: true });
  const me = h.join("Yan");
  assert.equal(h.game.seats.length, 1);
  h.advance(CFG.botFillWaitMs);
  assert.equal(h.game.seats.length, 10);
  assert.equal(h.game.phase, "ready");
  const bots = h.game.seats.map(id => h.game.clients.get(id)).filter(c => c.bot);
  assert.equal(bots.length, 9);
  assert.ok(bots.every(b => b.ready && b.skill >= 0.55 && b.skill <= 0.8));
  // public state marks bots honestly
  const st = h.game.stateFor(me.c);
  assert.equal(st.players.filter(p => p.bot).length, 9);
  h.game.handle(me.conn, { type: "ready" });
  assert.equal(h.game.phase, "lobby");
  assert.equal(h.last(me, "entry").prize, 5000);
  h.advance(CFG.lobbyMs);
  assert.equal(h.game.phase, "question");
  // bots answer on their own
  h.advance(9000);
  assert.ok(h.game.choices.size >= 5, "bots chose sides: " + h.game.choices.size);
  // play to champion: real always correct
  for (let i = 0; i < 200 && h.game.phase !== "champion"; i++) {
    if (h.game.phase === "question") {
      h.game.handle(me.conn, { type: "choose", side: h.game.current.correct });
      h.advance(1000);
    } else h.advance(1000);
  }
  assert.equal(h.game.phase, "champion");
  const champ = h.last(me, "champion");
  assert.ok(champ.winnerId);
  if (champ.winnerBot) {
    assert.equal(champ.prize, 0);
    assert.equal(h.last(me, "refund").amount, CFG.entryFee);
  }
  // rotate: bots removed, real re-queued and refilled next match
  h.advance(CFG.championMs);
  assert.ok(![...h.game.clients.values()].some(c => c.bot), "bots removed after match");
});

test("bots fill remaining seats when 6 real start ready", () => {
  const h = harness({ bots: true });
  const players = [];
  for (let i = 0; i < 6; i++) players.push(h.join("R" + i));
  assert.equal(h.game.phase, "ready");
  for (const p of players) h.game.handle(p.conn, { type: "ready" });
  assert.equal(h.game.phase, "lobby");
  assert.equal(h.game.seats.length, 10);
});


test("duplicate token takeover: second tab does not take a second seat", () => {
  const h = harness();
  const a = h.join("A");
  const conn2 = { inbox: [] };
  const b = h.game.handle(conn2, { type: "join", name: "A", token: "tok-A", cosmetic: "p1f2b3" });
  assert.equal(b.id, a.c.id);
  assert.equal(h.game.seats.length, 1);
  assert.equal(b.cosmetic, "p1f2b3");
});

test("reconnect intent: seated player can switch to watch before match", () => {
  const h = harness();
  const a = h.join("A");
  h.game.disconnect(a.conn);
  const conn2 = { inbox: [] };
  const b = h.game.handle(conn2, { type: "join", name: "A", token: "tok-A", spectate: true });
  assert.equal(b.role, "spectator");
  assert.equal(h.game.seats.includes(b.id), false);
  // and back to play
  const conn3 = { inbox: [] };
  const c = h.game.handle(conn3, { type: "join", name: "A", token: "tok-A" });
  assert.equal(c.role, "player");
});

test("voluntary leave mid-match: eliminated at once, no entry refund", () => {
  const h = harness();
  const players = startMatch(h, 6);
  h.game.handle(players[0].conn, { type: "leave" });
  assert.equal(h.game.alive.has(players[0].c.id), false);
  assert.equal(players[0].c.role, "spectator");
  h.game.disconnect(players[0].conn);
  h.advance(CFG.reconnectMs + 1000);
  assert.equal(h.game.pendingRefunds.has("tok-P1"), false);
});

test("active player cannot chat during question; react rate limit", () => {
  const h = harness();
  const players = startMatch(h, 6);
  const spec = h.join("Watcher", { spectate: true });
  assert.equal(h.game.chat(players[0].c, "က ဘက်"), false);
  assert.equal(spec.inbox.some(m => m.type === "chat"), false);
  for (let i = 0; i < 50; i++) h.game.handle(spec.conn, { type: "react", kind: "clap" });
  assert.equal(h.game.reactions.clap, 1);
});

test("bot champion: disconnected human entry refund is queued, not lost", () => {
  const h = harness({ bots: true });
  const me = h.join("Me");
  h.advance(CFG.botFillWaitMs);
  h.game.handle(me.conn, { type: "ready" });
  h.advance(CFG.lobbyMs);
  assert.equal(h.game.phase, "question");
  // answer wrong every round until eliminated, then disconnect
  for (let i = 0; i < 60 && h.game.alive.has(me.c.id); i++) {
    if (h.game.phase === "question") h.game.handle(me.conn, { type: "choose", side: 1 - h.game.current.correct });
    h.advance(1000);
  }
  assert.equal(h.game.alive.has(me.c.id), false);
  h.game.disconnect(me.conn);
  for (let i = 0; i < 600 && h.game.phase !== "champion"; i++) h.advance(1000);
  assert.equal(h.game.phase, "champion");
  const champ = h.last(me, "champion");
  assert.equal(champ, undefined); // offline at champion time
  const pending = h.game.pendingRefunds.get("tok-Me");
  assert.ok(pending && pending.amount === CFG.entryFee && pending.reason === "botChampion",
    "queued refund: " + JSON.stringify(pending));
  const conn2 = { inbox: [] };
  h.game.handle(conn2, { type: "join", name: "Me", token: "tok-Me" });
  assert.equal(conn2.inbox.find(m => m.type === "refund").amount, CFG.entryFee);
});

test("v18 final duel: question/reveal duel flags, longer reveal, state fields", () => {
  const h = harness();
  const players = startMatch(h, 6);
  // round 1: 2 correct, 4 wrong -> 2 alive (not a duel question)
  const c1 = h.game.current.correct;
  players.forEach((p, i) => h.game.handle(p.conn, { type: "choose", side: i < 2 ? c1 : 1 - c1 }));
  h.advance(questionTimeMs(1));
  const r1 = h.last(players[0], "reveal");
  assert.equal(r1.duel, false);
  assert.equal(r1.aliveCount, 2);
  assert.equal(r1.durationMs, CFG.revealMs);
  h.advance(CFG.revealMs);
  assert.equal(h.game.phase, "question");
  assert.equal(h.game.round, 2);
  // duel question: flags on question msg + state
  const q2 = h.last(players[0], "question");
  assert.equal(q2.duel, true);
  assert.equal(q2.aliveCount, 2);
  const st = h.game.stateFor(players[0].c);
  assert.equal(st.duel, true);
  assert.equal(st.difficulty, h.game.current.difficulty);
  assert.equal(st.question.aliveCount, 2);
  assert.equal(st.question.duel, true);
  // duel reveal: one correct, one wrong -> reveal lasts duelRevealMs
  const c2 = h.game.current.correct;
  const alive = players.filter(p => h.game.alive.has(p.c.id));
  assert.equal(alive.length, 2);
  alive.forEach((p, i) => h.game.handle(p.conn, { type: "choose", side: i === 0 ? c2 : 1 - c2 }));
  h.advance(questionTimeMs(2));
  assert.equal(h.game.phase, "reveal");
  const r2 = h.last(players[0], "reveal");
  assert.equal(r2.duel, true);
  assert.equal(r2.revive, false);
  assert.equal(r2.aliveCount, 1);
  assert.equal(r2.durationMs, CFG.duelRevealMs);
  assert.ok(r2.endsAt > 0);
  h.advance(CFG.revealMs); // normal reveal length is NOT enough in a duel
  assert.equal(h.game.phase, "reveal");
  h.advance(CFG.duelRevealMs - CFG.revealMs);
  assert.equal(h.game.phase, "champion");
});

test("v18 revive: flags + normal reveal duration; duel revive stays long", () => {
  const h = harness();
  const players = startMatch(h, 6);
  // all wrong with 6 alive: revive, not duel, normal duration
  const c1 = h.game.current.correct;
  players.forEach(p => h.game.handle(p.conn, { type: "choose", side: 1 - c1 }));
  h.advance(questionTimeMs(1));
  const r1 = h.last(players[0], "reveal");
  assert.equal(r1.revive, true);
  assert.equal(r1.duel, false);
  assert.equal(r1.aliveCount, 6);
  assert.equal(r1.durationMs, CFG.revealMs);
  h.advance(CFG.revealMs);
  assert.equal(h.game.phase, "question");
  // cut down to 2 alive
  const c2 = h.game.current.correct;
  players.forEach((p, i) => h.game.handle(p.conn, { type: "choose", side: i < 2 ? c2 : 1 - c2 }));
  h.advance(questionTimeMs(2) + CFG.revealMs);
  assert.equal(h.game.alive.size, 2);
  assert.equal(h.last(players[0], "question").duel, true);
  // both duelists wrong: revive AND duel, long reveal, then duel again
  const c3 = h.game.current.correct;
  const alive = players.filter(p => h.game.alive.has(p.c.id));
  alive.forEach(p => h.game.handle(p.conn, { type: "choose", side: 1 - c3 }));
  h.advance(questionTimeMs(3));
  const r3 = h.last(players[0], "reveal");
  assert.equal(r3.revive, true);
  assert.equal(r3.duel, true);
  assert.equal(r3.aliveCount, 2);
  assert.equal(r3.durationMs, CFG.duelRevealMs);
  assert.equal(h.game.alive.size, 2);
  h.advance(CFG.revealMs);
  assert.equal(h.game.phase, "reveal"); // still in the long duel reveal
  h.advance(CFG.duelRevealMs - CFG.revealMs);
  assert.equal(h.game.phase, "question");
  assert.equal(h.last(players[0], "question").duel, true);
});
