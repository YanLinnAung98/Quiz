// v36 Week 5: account deletion, chat report/block, PII-free
// analytics, question review, server-credited live prize guard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { AccountCore, nameKey, sanitizeProfile, defaultProfile } from "../src/account.js";
import { RoomGame } from "../src/game.js";

const ADMIN_KEY = "test-admin-key-123";
const ADMIN_HASH = createHash("sha256").update(ADMIN_KEY).digest("hex");

function world() {
  let now = 1700000000000;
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
        now: () => now, rng, iterations: 1000, adminKeyHash: ADMIN_HASH,
        callAccount: (key, action, body) => coreFor("acct:" + key).handle(action, body),
        callDirectory: (action, body) => coreFor("directory:main").handle(action, body)
      }));
    }
    return cores.get(doName);
  }
  const api = (name, action, body) =>
    coreFor("acct:" + nameKey(name)).handle(action, { name, ...body });
  const dir = (action, body) => coreFor("directory:main").handle(action, body || {});
  return { api, dir, coreFor, tick: ms => { now += ms; } };
}
async function admin(w) {
  const login = await w.dir("admin-login", { key: ADMIN_KEY });
  assert.equal(login.status, 200);
  return login.adminToken;
}

test("account delete: needs session + PIN + typed confirm; purges account, directory, friends, reports", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const b = await w.api("Su Su", "register", { pin: "2222" });
  await w.api("Aung Aung", "friend-request", { token: a.token, target: "Su Su" });
  await w.api("Su Su", "friend-respond", { token: b.token, from: "Aung Aung", accept: true });
  /* reported question + chat report about Aung, by Aung */
  const prof = { ...a.profile, reported: [7] };
  w.tick(2000);
  await w.api("Aung Aung", "sync", { token: a.token, profile: prof });
  await w.api("Su Su", "chat-report", { token: b.token, target: "Aung Aung", text: "bad words here" });
  await w.api("Aung Aung", "chat-report", { token: a.token, target: "Su Su", text: "spam spam" });

  /* wrong confirm / wrong PIN / no session all refused */
  assert.equal((await w.api("Aung Aung", "account-delete",
    { token: a.token, pin: "1111", confirm: "yes" })).error, "confirm_required");
  assert.equal((await w.api("Aung Aung", "account-delete",
    { token: a.token, pin: "9999", confirm: "DELETE" })).error, "wrong_pin");
  assert.equal((await w.api("Aung Aung", "account-delete",
    { token: "x".repeat(64), pin: "1111", confirm: "DELETE" })).status, 401);
  assert.equal((await w.api("Aung Aung", "me", { token: a.token })).status, 200);

  const del = await w.api("Aung Aung", "account-delete",
    { token: a.token, pin: "1111", confirm: "DELETE" });
  assert.equal(del.status, 200); assert.equal(del.deleted, true);

  /* account + sessions gone; name can register fresh */
  assert.equal((await w.api("Aung Aung", "me", { token: a.token })).status, 404);
  assert.equal((await w.api("Aung Aung", "login", { pin: "1111" })).status, 404);
  const fresh = await w.api("Aung Aung", "register", { pin: "5555" });
  assert.equal(fresh.status, 200);
  assert.equal(fresh.profile.coins, 500);

  /* friend list of Su Su no longer holds the deleted account */
  const bState = await w.api("Su Su", "friends-state", { token: b.token });
  assert.equal(bState.friends.length, 0);

  /* directory purge: chat reports both ways gone (fresh register has
     no reports), question reports of deleted user gone */
  const tok = await admin(w);
  const chat = await w.dir("admin-chat-reports", { adminToken: tok });
  assert.equal(chat.reports.length, 0);
  const q = await w.dir("admin-reports", { adminToken: tok });
  assert.equal(q.reports.find(r => r.id === 7), undefined);
  const stats = await w.dir("admin-stats", { adminToken: tok });
  assert.equal(stats.stats.accounts, 2); /* Su Su + fresh Aung Aung */
});

test("chat report: dedupe per reporter, admin review flow, block stops report + requests", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const b = await w.api("Su Su", "register", { pin: "2222" });
  const c = await w.api("Ko Ko", "register", { pin: "3333" });

  assert.equal((await w.api("Aung Aung", "chat-report",
    { token: a.token, target: "Aung Aung", text: "self" })).error, "bad_target");
  const r1 = await w.api("Aung Aung", "chat-report",
    { token: a.token, target: "Su Su", text: "very bad message", reason: "ဆဲဆိုသည်" });
  assert.equal(r1.status, 200); assert.equal(r1.count, 1);
  const dup = await w.api("Aung Aung", "chat-report",
    { token: a.token, target: "Su Su", text: "very bad message" });
  assert.equal(dup.count, 1); /* same reporter + message deduped */
  const r2 = await w.api("Ko Ko", "chat-report",
    { token: c.token, target: "Su Su", text: "very bad message" });
  assert.equal(r2.count, 2);

  const tok = await admin(w);
  const list = await w.dir("admin-chat-reports", { adminToken: tok });
  assert.equal(list.reports.length, 1);
  assert.equal(list.reports[0].name, "Su Su");
  assert.equal(list.reports[0].text, "very bad message");
  assert.equal(list.openCount, 1);
  const rev = await w.dir("admin-chat-report-review",
    { adminToken: tok, id: list.reports[0].id, action: "reviewed" });
  assert.equal(rev.status, 200);
  const list2 = await w.dir("admin-chat-reports", { adminToken: tok });
  assert.equal(list2.reports[0].status, "reviewed");
  assert.equal(list2.openCount, 0);
  assert.equal((await w.dir("admin-chat-reports", { adminToken: "x".repeat(64) })).status, 401);

  /* block: Aung blocks Su Su -> cannot report her, she cannot request him */
  await w.api("Aung Aung", "friend-block", { token: a.token, target: "Su Su" });
  assert.equal((await w.api("Aung Aung", "chat-report",
    { token: a.token, target: "Su Su", text: "again" })).error, "you_blocked");
  assert.equal((await w.api("Su Su", "friend-request",
    { token: b.token, target: "Aung Aung" })).error, "blocked_by_target");
  const found = await w.api("Su Su", "friends-search", { token: b.token, query: "aung" });
  assert.equal(found.results.length, 0); /* hidden from search */
});

test("analytics: allowlisted aggregate only, admin view, no PII stored", async () => {
  const w = world();
  assert.equal((await w.dir("analytics", { event: "game_start", mode: "solo" })).status, 200);
  await w.dir("analytics", { event: "game_start", mode: "solo" });
  await w.dir("analytics", { event: "game_finish", mode: "solo" });
  await w.dir("analytics", { event: "drop_off", mode: "live" });
  await w.dir("analytics", { event: "error", mode: "app" });
  assert.equal((await w.dir("analytics", { event: "click", mode: "solo" })).status, 400);
  assert.equal((await w.dir("analytics",
    { event: "game_start", mode: "solo", name: "Aung", device: "xyz" })).status, 200);
  const tok = await admin(w);
  const view = await w.dir("admin-analytics", { adminToken: tok });
  assert.equal(view.days.length, 1);
  assert.equal(view.days[0].events["game_start:solo"], 3);
  assert.equal(view.days[0].events["game_finish:solo"], 1);
  assert.equal(view.days[0].events["drop_off:live"], 1);
  assert.equal(JSON.stringify(view).includes("Aung"), false);
  assert.equal(JSON.stringify(view).includes("xyz"), false);
});

test("question review: exclude/fixed/clear, public excluded list, admin list shows status", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  w.tick(2000);
  await w.api("Aung Aung", "sync",
    { token: a.token, profile: { ...a.profile, reported: [3, 4] } });
  const tok = await admin(w);
  let list = await w.dir("admin-reports", { adminToken: tok });
  assert.equal(list.reports.find(r => r.id === 3).review, "open");
  assert.equal((await w.dir("admin-question-review",
    { adminToken: tok, id: 3, action: "exclude" })).status, 200);
  await w.dir("admin-question-review", { adminToken: tok, id: 4, action: "fixed" });
  const ex = await w.dir("dir-question-excluded", {});
  assert.deepEqual(ex.excluded, [3]);
  list = await w.dir("admin-reports", { adminToken: tok });
  assert.equal(list.reports.find(r => r.id === 3).review, "exclude");
  assert.equal(list.reports.find(r => r.id === 4).review, "fixed");
  assert.equal(list.excludedCount, 1);
  await w.dir("admin-question-review", { adminToken: tok, id: 3, action: "clear" });
  assert.deepEqual((await w.dir("dir-question-excluded", {})).excluded, []);
  assert.equal((await w.dir("admin-question-review",
    { adminToken: tok, id: 999999, action: "exclude" })).status, 404);
});

test("sync preserves reduceMotion/onboarded/liveReminder/blockedChat", () => {
  const p = defaultProfile("Aung");
  p.feat.settings.reduceMotion = true;
  p.feat.onboarded = true;
  p.feat.liveReminder = true;
  p.feat.blockedChat = ["Su Su", "su su", "Ko Ko"];
  const clean = sanitizeProfile(p, p);
  assert.equal(clean.feat.settings.reduceMotion, true);
  assert.equal(clean.feat.onboarded, true);
  assert.equal(clean.feat.liveReminder, true);
  assert.deepEqual(clean.feat.blockedChat, ["su su", "ko ko"]);
});

test("live prize int-credit: token verified, idempotent, sync-race guard", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const core = w.coreFor("acct:aung aung");
  /* wrong token refused */
  assert.equal((await core.handle("int-credit",
    { token: "x".repeat(64), amount: 5000, ref: "live-prize:1", why: "live-prize", guardSyncGain: true })).status, 401);
  /* normal credit */
  const c1 = await core.handle("int-credit",
    { token: a.token, amount: 5000, ref: "live-prize:1", why: "live-prize", guardSyncGain: true });
  assert.equal(c1.coins, 5500);
  const c1b = await core.handle("int-credit",
    { token: a.token, amount: 5000, ref: "live-prize:1", why: "live-prize", guardSyncGain: true });
  assert.equal(c1b.already, true); assert.equal(c1b.coins, 5500);
  /* race: client sync added the prize first -> credit skipped */
  w.tick(2000);
  const me = await w.api("Aung Aung", "me", { token: a.token });
  const s = await w.api("Aung Aung", "sync",
    { token: a.token, profile: { ...me.profile, coins: me.profile.coins + 3000 } });
  assert.equal(s.profile.coins, 8500);
  const c2 = await core.handle("int-credit",
    { token: a.token, amount: 3000, ref: "live-prize:2", why: "live-prize", guardSyncGain: true });
  assert.equal(c2.alreadyReflected, true);
  assert.equal(c2.coins, 8500); /* not doubled */
});

test("RoomGame champion: account winner prize server-credited flag, guest not", async () => {
  const prizes = [];
  const sent = [];
  let now = 1700000000000;
  const game = new RoomGame({
    send: (client, msg) => sent.push(msg),
    now: () => now, random: () => 0.5,
    schedule: () => 1, cancel: () => {},
    onPrize: p => prizes.push(p)
  });
  const connA = {}, connB = {};
  game.handle(connA, { type: "join", name: "Aung Aung", char: "taikpon",
    token: "tok-a", account: { name: "Aung Aung", token: "acct-token-a-0123456789-0123456789" } });
  game.handle(connB, { type: "join", name: "Guest", char: "modern", token: "tok-b" });
  /* force a finished match with Aung as sole alive */
  game.phase = "reveal"; game.prize = 1000;
  const aClient = [...game.clients.values()].find(c => c.name === "Aung Aung");
  game.seats = [...game.clients.keys()];
  game.alive = new Set([aClient.id]);
  game._finishMatch();
  assert.equal(prizes.length, 1);
  assert.equal(prizes[0].amount, 1000);
  assert.equal(prizes[0].name, "Aung Aung");
  const champ = sent.find(m => m.type === "champion");
  assert.equal(champ.prizeServerCredited, true);
  assert.equal(champ.prize, 1000);
});
