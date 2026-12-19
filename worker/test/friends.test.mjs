// Online friends + async challenge tests (Step 2) — node --test worker/test/
// Account DO များနှင့် directory DO ကို in-memory core များဖြင့် တုပသည်။
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccountCore, nameKey } from "../src/account.js";
import { QUESTIONS } from "../src/questions.js";

function world() {
  let now = 1700000000000;
  let seed = 424242;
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
  return { api, coreFor, tick: ms => { now += ms; } };
}

async function twoFriends(w) {
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const b = await w.api("Aung Khant", "register", { pin: "2222" });
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  return { a, b };
}

test("search exact+prefix, request, accept, friends list with level/character/lastActive", async () => {
  const w = world();
  const { a, b } = await twoFriends(w);
  await w.api("Su Su", "register", { pin: "3333" });

  const found = await w.api("Aung Aung", "friends-search", { token: a.token, query: "aung" });
  assert.equal(found.status, 200);
  assert.deepEqual(found.results.map(r => r.name), ["Aung Khant"]); /* ကိုယ့်အမည် မပါ */
  assert.equal(found.results[0].status, "none");
  assert.equal(found.results[0].level, 1);
  assert.ok(found.results[0].character);
  assert.ok(found.results[0].lastActive > 0);

  const exact = await w.api("Aung Aung", "friends-search", { token: a.token, query: "Su Su" });
  assert.equal(exact.results[0].name, "Su Su");

  const req = await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  assert.equal(req.status, 200);
  const dup = await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  assert.equal(dup.error, "already_sent");

  const bState = await w.api("Aung Khant", "friends-state", { token: b.token });
  assert.deepEqual(bState.incoming.map(x => x.name), ["Aung Aung"]);
  const notif = await w.api("Aung Khant", "notifications", { token: b.token });
  assert.equal(notif.requests, 1); assert.equal(notif.total, 1);

  const acc = await w.api("Aung Khant", "friend-respond",
    { token: b.token, from: "Aung Aung", accept: true });
  assert.equal(acc.status, 200);
  const aState = await w.api("Aung Aung", "friends-state", { token: a.token });
  assert.deepEqual(aState.friends.map(x => x.name), ["Aung Khant"]);
  assert.deepEqual(aState.friends[0].tally, { w: 0, l: 0, d: 0 });
  const bState2 = await w.api("Aung Khant", "friends-state", { token: b.token });
  assert.deepEqual(bState2.friends.map(x => x.name), ["Aung Aung"]);
  assert.equal(bState2.incoming.length, 0);
});

test("decline, remove, block hides from search and stops requests, unblock", async () => {
  const w = world();
  const { a, b } = await twoFriends(w);
  await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  await w.api("Aung Khant", "friend-respond", { token: b.token, from: "Aung Aung", accept: false });
  let aState = await w.api("Aung Aung", "friends-state", { token: a.token });
  assert.equal(aState.outgoing.length, 0);

  await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  await w.api("Aung Khant", "friend-respond", { token: b.token, from: "Aung Aung", accept: true });
  await w.api("Aung Aung", "friend-remove", { token: a.token, target: "Aung Khant" });
  const bState = await w.api("Aung Khant", "friends-state", { token: b.token });
  assert.equal(bState.friends.length, 0); /* နှစ်ဘက်စလုံး ဖယ်သည် */

  await w.api("Aung Khant", "friend-block", { token: b.token, target: "Aung Aung" });
  const found = await w.api("Aung Aung", "friends-search", { token: a.token, query: "Aung Khant" });
  assert.equal(found.results.length, 0); /* block ထားသူကို မမြင်ရ */
  const req = await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  assert.equal(req.error, "blocked_by_target");

  await w.api("Aung Khant", "friend-unblock", { token: b.token, target: "Aung Aung" });
  const req2 = await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  assert.equal(req2.status, 200);
});

test("async challenge: same 10 questions, server score, winner coin + tally, idempotent", async () => {
  const w = world();
  const { a, b } = await twoFriends(w);
  await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  await w.api("Aung Khant", "friend-respond", { token: b.token, from: "Aung Aung", accept: true });

  const notFriend = await w.api("Aung Aung", "challenge-create", { token: a.token, target: "Su Su" });
  assert.equal(notFriend.error, "not_friends");

  const created = await w.api("Aung Aung", "challenge-create", { token: a.token, target: "Aung Khant" });
  assert.equal(created.status, 200);
  const id = created.challenge.id;
  assert.match(id, /^CH-/);

  const playA = await w.api("Aung Aung", "challenge-play", { token: a.token, id });
  const playB = await w.api("Aung Khant", "challenge-play", { token: b.token, id });
  assert.equal(playA.questionIds.length, 10);
  assert.deepEqual(playA.questionIds, playB.questionIds); /* မေးခွန်းအတူတူ */
  assert.equal(playA.seed, playB.seed);

  const byId = {}; QUESTIONS.forEach(q => { byId[q.id] = q; });
  const allRight = playA.questionIds.map(qid => ({ id: qid, choice: byId[qid].correct, timeLeft: 5 }));
  const allWrong = playB.questionIds.map(qid => ({ id: qid, choice: byId[qid].wrong[0], timeLeft: 5 }));

  const subA = await w.api("Aung Aung", "challenge-submit", { token: a.token, id, answers: allRight });
  assert.equal(subA.status, 200);
  assert.equal(subA.settled, false);
  assert.equal(subA.challenge.myScore, 10 * (100 + 50)); /* server က တွက်သည် */
  assert.equal(subA.challenge.myCorrect, 10);
  const again = await w.api("Aung Aung", "challenge-submit", { token: a.token, id, answers: allRight });
  assert.equal(again.error, "already_played");

  const notifB = await w.api("Aung Khant", "notifications", { token: b.token });
  assert.equal(notifB.awaiting, 1);

  const coinsBefore = (await w.api("Aung Aung", "me", { token: a.token })).profile.coins;
  const subB = await w.api("Aung Khant", "challenge-submit", { token: b.token, id, answers: allWrong });
  assert.equal(subB.settled, true);
  assert.equal(subB.challenge.result, "lose");
  assert.equal(subB.challenge.oppScore, 1500);

  const coinsAfter = (await w.api("Aung Aung", "me", { token: a.token })).profile.coins;
  assert.equal(coinsAfter - coinsBefore, 200); /* အနိုင်ဆု server ledger */

  const aState = await w.api("Aung Aung", "friends-state", { token: a.token, markSeen: true });
  assert.deepEqual(aState.friends[0].tally, { w: 1, l: 0, d: 0 });
  assert.equal(aState.challenges[0].result, "win");
  const notifA = await w.api("Aung Aung", "notifications", { token: a.token });
  assert.equal(notifA.unseen, 0); /* markSeen ပြီးရင် badge ရှင်း */
});

test("challenge decline/cancel + expiry + draw reward", async () => {
  const w = world();
  const { a, b } = await twoFriends(w);
  await w.api("Aung Aung", "friend-request", { token: a.token, target: "Aung Khant" });
  await w.api("Aung Khant", "friend-respond", { token: b.token, from: "Aung Aung", accept: true });

  const c1 = await w.api("Aung Aung", "challenge-create", { token: a.token, target: "Aung Khant" });
  const dec = await w.api("Aung Khant", "challenge-decline", { token: b.token, id: c1.challenge.id });
  assert.equal(dec.challenge.status, "declined");

  const c2 = await w.api("Aung Aung", "challenge-create", { token: a.token, target: "Aung Khant" });
  w.tick(8 * 24 * 3600 * 1000);
  const expired = await w.api("Aung Khant", "challenge-play", { token: b.token, id: c2.challenge.id });
  assert.equal(expired.error, "challenge_expired");

  const c3 = await w.api("Aung Aung", "challenge-create", { token: a.token, target: "Aung Khant" });
  const play = await w.api("Aung Aung", "challenge-play", { token: a.token, id: c3.challenge.id });
  const byId = {}; QUESTIONS.forEach(q => { byId[q.id] = q; });
  const answers = play.questionIds.map(qid => ({ id: qid, choice: byId[qid].wrong[0], timeLeft: 0 }));
  await w.api("Aung Aung", "challenge-submit", { token: a.token, id: c3.challenge.id, answers });
  const subB = await w.api("Aung Khant", "challenge-submit", { token: b.token, id: c3.challenge.id, answers });
  assert.equal(subB.challenge.result, "draw");
  assert.equal(subB.reward, 50);
  assert.equal(subB.profile.coins, 550); /* 500 + သရေဆု ၅၀ */
});

test("live invite code create/redeem/expire; guest redeem without account", async () => {
  const w = world();
  const { a } = await twoFriends(w);
  const inv = await w.api("Aung Aung", "live-invite-create", { token: a.token });
  assert.match(inv.code, /^LV-/);
  const redeemed = await w.api("Guest Name", "live-invite-redeem", { code: inv.code });
  assert.equal(redeemed.status, 200);
  assert.equal(redeemed.hostName, "Aung Aung");
  w.tick(3 * 3600 * 1000);
  const expired = await w.api("Guest Name", "live-invite-redeem", { code: inv.code });
  assert.equal(expired.error, "invite_expired");
});

test("unauthenticated friends actions rejected; public profile only name/level/character/lastActive", async () => {
  const w = world();
  const { a } = await twoFriends(w);
  const bad = await w.api("Aung Aung", "friends-state", { token: "x".repeat(64) });
  assert.equal(bad.error, "bad_token");
  const found = await w.api("Aung Aung", "friends-search", { token: a.token, query: "Aung Khant" });
  assert.deepEqual(Object.keys(found.results[0]).sort(),
    ["avatarUrl", "avatarVersion", "character", "lastActive", "level", "name", "status"]);
});
