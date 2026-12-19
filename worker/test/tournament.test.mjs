// v30 real server tournament tests — node --test worker/test/
// Same in-memory DO world as friends.test.mjs (account DOs + directory DO).
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccountCore, nameKey, TOUR_CFG, yangonDateStr,
         tourWeekStart, tourAddDays, tourQuestionIds } from "../src/account.js";
import { QUESTIONS } from "../src/questions.js";

const byId = {};
QUESTIONS.forEach(q => { byId[q.id] = q; });

function world(startMs) {
  /* default: 2026-12-19 05:00 UTC = 11:30 Yangon (Saturday) */
  let now = startMs != null ? startMs : Date.UTC(2026, 11, 19, 5, 0, 0);
  let seed = 987654;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const cores = new Map();
  function coreFor(doName) {
    if (!cores.has(doName)) {
      const store = new Map();
      cores.set(doName, new AccountCore({
        get: async k => store.get(k),
        put: async (k, v) => { store.set(k, structuredClone(v)); },
        delete: async k => { store.delete(k); }
      }, {
        now: () => now, rng, iterations: 1000,
        callAccount: (key, action, body) => coreFor("acct:" + key).handle(action, body),
        callDirectory: (action, body) => coreFor("directory:main").handle(action, body)
      }));
    }
    return cores.get(doName);
  }
  const api = (name, action, body) =>
    coreFor("acct:" + nameKey(name)).handle(action, { name, ...body });
  return { api, coreFor, tick: ms => { now += ms; },
           setNow: ms => { now = ms; }, now: () => now };
}

async function register(w, name, pin = "1111") {
  const r = await w.api(name, "register", { pin });
  assert.equal(r.status, 200, name + " register");
  return r;
}
/* play a full attempt: answerFn(questionPayload) -> choice text or null;
   advanceMs per question simulates thinking time */
async function playAll(w, name, token, answerFn, advanceMs = 1000) {
  const seen = [];
  let r = await w.api(name, "tournament-start", { token });
  assert.equal(r.status, 200);
  while (!r.done) {
    if (r.reveal) { /* expired-resume reveal: next start issues next q */
      r = await w.api(name, "tournament-start", { token });
      continue;
    }
    const q = r.question;
    assert.ok(q, "question issued");
    seen.push(q);
    w.tick(advanceMs);
    r = await w.api(name, "tournament-answer",
      { token, idx: q.idx, choice: answerFn(q) });
    assert.equal(r.status, 200);
    if (!r.done) r = await w.api(name, "tournament-start", { token });
  }
  return { seen, result: r.result, coins: r.coins, attempt: r.attempt };
}
const correctChoice = q => byId[q.id].correct;
const wrongChoice = q => q.choices.find(c => c !== byId[q.id].correct);

test("same 10 questions for everyone that Yangon day; payload hides answer", async () => {
  const w = world();
  const a = await register(w, "Aung Aung");
  const b = await register(w, "Su Su", "2222");
  const date = yangonDateStr(w.now());
  assert.equal(date, "2026-12-19");
  assert.deepEqual(tourQuestionIds(date), tourQuestionIds(date));
  assert.equal(new Set(tourQuestionIds(date)).size, 10);

  const pa = await playAll(w, "Aung Aung", a.token, correctChoice);
  const pb = await playAll(w, "Su Su", b.token, correctChoice);
  assert.deepEqual(pa.seen.map(q => q.id), tourQuestionIds(date));
  assert.deepEqual(pb.seen.map(q => q.id), pa.seen.map(q => q.id));
  for (const q of pa.seen) {
    /* anti-cheat: no correct/explanation/answer fields before answering,
       and no other question's text leaks in the payload */
    assert.equal("correct" in q, false);
    assert.equal("correctChoice" in q, false);
    assert.equal("explanation" in q, false);
    assert.equal("answer" in q, false);
    assert.equal(q.choices.length, 4);
    assert.deepEqual([...q.choices].sort(),
      [byId[q.id].correct, ...byId[q.id].wrong].sort());
    const json = JSON.stringify(q);
    assert.ok(!json.includes(byId[q.id].explanation),
      "explanation not in payload");
  }
});

test("reveal only after answering; scoring = 100 + speed bonus, server-timed", async () => {
  const w = world();
  const a = await register(w, "Aung Aung");
  let r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  const q = r.question;
  const limit = TOUR_CFG.timeLimitSec[q.difficulty];
  assert.equal(q.timeLimitSec, limit);
  assert.ok(q.remainingMs <= limit * 1000 && q.remainingMs > limit * 1000 - 1000);
  w.tick(2000); /* answer after exactly 2s */
  r = await w.api("Aung Aung", "tournament-answer",
    { token: a.token, idx: q.idx, choice: correctChoice(q) });
  assert.equal(r.reveal.wasCorrect, true);
  assert.equal(r.reveal.correctChoice, byId[q.id].correct);
  assert.equal(r.reveal.explanation, byId[q.id].explanation);
  assert.equal(r.reveal.points, 100 + Math.round(limit - 2) * 10);
  /* wrong answer scores 0 and still reveals */
  r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  const q2 = r.question;
  w.tick(1000);
  r = await w.api("Aung Aung", "tournament-answer",
    { token: a.token, idx: q2.idx, choice: wrongChoice(q2) });
  assert.equal(r.reveal.wasCorrect, false);
  assert.equal(r.reveal.points, 0);
  assert.equal(r.attempt.correct, 1);
});

test("timeout: late correct answer scores 0; client timeout (null) scores 0", async () => {
  const w = world();
  const a = await register(w, "Aung Aung");
  let r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  const q = r.question;
  w.tick(q.timeLimitSec * 1000 + TOUR_CFG.graceMs + 5000);
  r = await w.api("Aung Aung", "tournament-answer",
    { token: a.token, idx: q.idx, choice: correctChoice(q) });
  assert.equal(r.reveal.timedOut, true);
  assert.equal(r.reveal.wasCorrect, false);
  assert.equal(r.reveal.points, 0);
  assert.equal(r.reveal.correctChoice, byId[q.id].correct);
  /* null choice = timeout/give up */
  r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  const q2 = r.question;
  r = await w.api("Aung Aung", "tournament-answer",
    { token: a.token, idx: q2.idx, choice: null });
  assert.equal(r.reveal.timedOut, true);
  assert.equal(r.reveal.points, 0);
});

test("one attempt per day + resume same attempt after disconnect", async () => {
  const w = world();
  const a = await register(w, "Aung Aung");
  let r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  const first = r.question;
  /* disconnect/reload mid-question: same question, clock kept running */
  w.tick(3000);
  r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  assert.equal(r.question.id, first.id);
  assert.equal(r.question.idx, 0);
  assert.ok(r.question.remainingMs < first.remainingMs - 2000);
  /* answer it, disconnect during explanation: next clock not started */
  r = await w.api("Aung Aung", "tournament-answer",
    { token: a.token, idx: 0, choice: correctChoice(first) });
  const scoreAfter1 = r.attempt.score;
  w.tick(3600 * 1000); /* an hour reading the explanation */
  r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  assert.equal(r.question.idx, 1);
  assert.equal(r.question.scoreSoFar, scoreAfter1);
  assert.ok(r.question.remainingMs > r.question.timeLimitSec * 1000 - 1000);
  /* stale idx cannot re-answer */
  const stale = await w.api("Aung Aung", "tournament-answer",
    { token: a.token, idx: 0, choice: correctChoice(first) });
  assert.equal(stale.status, 409);
  /* finish, then starting again returns done — no second attempt */
  let cur = r;
  while (!cur.done) {
    const q = cur.question;
    w.tick(500);
    cur = await w.api("Aung Aung", "tournament-answer",
      { token: a.token, idx: q.idx, choice: correctChoice(q) });
    if (!cur.done) cur = await w.api("Aung Aung", "tournament-start", { token: a.token });
  }
  const again = await w.api("Aung Aung", "tournament-start", { token: a.token });
  assert.equal(again.done, true);
  assert.equal(again.question, null);
  assert.equal(again.result.score, cur.result.score);
  const board = await w.api("Aung Aung", "tournament-board", { token: a.token });
  assert.equal(board.attempt.status, "done");
  assert.equal(board.daily.participants, 1);
});

test("resume after current question expired: timeout reveal, next not issued", async () => {
  const w = world();
  const a = await register(w, "Aung Aung");
  let r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  const q = r.question;
  w.tick(q.timeLimitSec * 1000 + TOUR_CFG.graceMs + 60000);
  r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  assert.equal(r.question, null);
  assert.ok(r.reveal);
  assert.equal(r.reveal.timedOut, true);
  assert.equal(r.reveal.id, q.id);
  assert.equal(r.attempt.idx, 1);
  assert.equal(r.attempt.score, 0);
  r = await w.api("Aung Aung", "tournament-start", { token: a.token });
  assert.equal(r.question.idx, 1);
});

test("prize = correct x 20 credited once (idempotent), no rank bonus", async () => {
  const w = world();
  const a = await register(w, "Aung Aung");
  const before = (await w.api("Aung Aung", "me", { token: a.token })).profile.coins;
  /* 7 correct, 3 wrong, fast answers; sole player = rank 1, but the
     prize must still be exactly 7x20 (no instant rank-1 bonus) */
  let n = 0;
  const { result } = await playAll(w, "Aung Aung", a.token,
    q => (++n <= 7 ? correctChoice(q) : wrongChoice(q)), 400);
  assert.equal(result.correct, 7);
  assert.equal(result.rank, 1);
  assert.equal(result.prize, 140);
  assert.equal(result.prizeCredited, true);
  const mid = (await w.api("Aung Aung", "me", { token: a.token })).profile.coins;
  assert.equal(mid, before + 140);
  /* repeated start/board/answer after done never double-pays */
  await w.api("Aung Aung", "tournament-start", { token: a.token });
  await w.api("Aung Aung", "tournament-board", { token: a.token });
  await w.api("Aung Aung", "tournament-answer",
    { token: a.token, idx: 9, choice: "x" });
  const after = (await w.api("Aung Aung", "me", { token: a.token })).profile.coins;
  assert.equal(after, before + 140);
});

test("guest can view boards but cannot play or submit", async () => {
  const w = world();
  const a = await register(w, "Aung Aung");
  await playAll(w, "Aung Aung", a.token, correctChoice, 500);
  /* guest board (no account at all under this name) */
  const guest = await w.api("ဧည့်သည်", "tournament-board", {});
  assert.equal(guest.status, 200);
  assert.equal(guest.guest, true);
  assert.equal(guest.daily.rows.length, 1);
  assert.equal(guest.daily.me, null);
  assert.equal(guest.attempt.status, "not_started");
  /* guest naming a real player without a token gets no "me" */
  const impostor = await w.api("Aung Aung", "tournament-board", {});
  assert.equal(impostor.guest, true);
  assert.equal(impostor.daily.me, null);
  /* no token / bad token cannot start or answer */
  const noTok = await w.api("ဧည့်သည်", "tournament-start", {});
  assert.ok(noTok.status === 401 || noTok.status === 404);
  const badTok = await w.api("Aung Aung", "tournament-start",
    { token: "f".repeat(64) });
  assert.equal(badTok.status, 401);
  const badAns = await w.api("Aung Aung", "tournament-answer",
    { token: "f".repeat(64), idx: 0, choice: "x" });
  assert.equal(badAns.status, 401);
});

test("board ordering, my rank beyond top rows, participants, photo fields", async () => {
  const w = world();
  const players = [];
  /* 5 players with decreasing correct counts -> deterministic order */
  for (let i = 0; i < 5; i++) {
    const name = "Player " + (i + 1);
    const reg = await register(w, name, "111" + i);
    let n = 0;
    const target = 10 - i * 2;
    await playAll(w, name, reg.token,
      q => (++n <= target ? correctChoice(q) : wrongChoice(q)), 300);
    players.push({ name, token: reg.token });
  }
  const board = await w.api("Player 5", "tournament-board",
    { token: players[4].token });
  assert.equal(board.daily.participants, 5);
  assert.deepEqual(board.daily.rows.map(r => r.name),
    ["Player 1", "Player 2", "Player 3", "Player 4", "Player 5"]);
  assert.deepEqual(board.daily.rows.map(r => r.rank), [1, 2, 3, 4, 5]);
  assert.deepEqual(board.daily.rows.map(r => r.correct), [10, 8, 6, 4, 2]);
  assert.equal(board.daily.me.rank, 5);
  assert.equal(board.daily.me.me, true);
  for (const row of board.daily.rows) {
    assert.ok("character" in row && "avatarVersion" in row && "score" in row);
  }
  /* in-progress players are not on the board yet */
  const late = await register(w, "Late Player", "9999");
  await w.api("Late Player", "tournament-start", { token: late.token });
  const board2 = await w.api("ဧည့်သည်", "tournament-board", {});
  assert.equal(board2.daily.participants, 5);
  assert.ok(!board2.daily.rows.some(r => r.name === "Late Player"));
});

test("weekly board = sum of daily scores Mon-Sun Yangon week", async () => {
  /* Monday 2026-12-14 11:30 Yangon = 05:00 UTC */
  const w = world(Date.UTC(2026, 11, 14, 5, 0, 0));
  assert.equal(yangonDateStr(w.now()), "2026-12-14");
  assert.equal(tourWeekStart("2026-12-14"), "2026-12-14");
  assert.equal(tourWeekStart("2026-12-20"), "2026-12-14"); /* Sunday */
  assert.equal(tourWeekStart("2026-12-21"), "2026-12-21"); /* next Monday */
  const a = await register(w, "Aung Aung");
  const b = await register(w, "Su Su", "2222");
  const mon = await playAll(w, "Aung Aung", a.token, correctChoice, 500);
  await playAll(w, "Su Su", b.token, wrongChoice, 500);
  /* Wednesday: Aung plays again (new day, new questions) */
  w.setNow(Date.UTC(2026, 11, 16, 5, 0, 0));
  assert.notDeepEqual(tourQuestionIds("2026-12-16"), tourQuestionIds("2026-12-14"));
  const wed = await playAll(w, "Aung Aung", a.token, correctChoice, 500);
  let board = await w.api("Aung Aung", "tournament-board", { token: a.token });
  assert.equal(board.weekly.weekStart, "2026-12-14");
  assert.equal(board.weekly.weekEnd, "2026-12-20");
  assert.equal(board.weekly.me.score, mon.result.score + wed.result.score);
  assert.equal(board.weekly.me.correct, 20);
  assert.equal(board.weekly.me.days, 2);
  assert.equal(board.weekly.me.myDays["2026-12-14"], mon.result.score);
  assert.equal(board.weekly.me.myDays["2026-12-16"], wed.result.score);
  assert.equal(board.weekly.rows[0].name, "Aung Aung");
  assert.equal(board.weekly.participants, 2);
  /* daily board on Wednesday only counts Wednesday */
  assert.equal(board.daily.participants, 1);
  assert.equal(board.daily.me.score, wed.result.score);
  /* next Monday the weekly board resets */
  w.setNow(Date.UTC(2026, 11, 21, 5, 0, 0));
  board = await w.api("Aung Aung", "tournament-board", { token: a.token });
  assert.equal(board.weekly.weekStart, "2026-12-21");
  assert.equal(board.weekly.participants, 0);
  assert.equal(board.weekly.me, null);
  assert.equal(board.attempt.status, "not_started");
  assert.equal(tourAddDays("2026-12-21", 6), "2026-12-27");
});

test("empty board state: no rows, no participants, guest + account", async () => {
  const w = world();
  const guest = await w.api("ဧည့်သည်", "tournament-board", {});
  assert.equal(guest.daily.rows.length, 0);
  assert.equal(guest.daily.participants, 0);
  assert.equal(guest.weekly.rows.length, 0);
  assert.equal(guest.maxPrize, 200);
  const a = await register(w, "Aung Aung");
  const mine = await w.api("Aung Aung", "tournament-board", { token: a.token });
  assert.equal(mine.guest, false);
  assert.equal(mine.attempt.status, "not_started");
  assert.equal(mine.daily.me, null);
});
