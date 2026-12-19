// Payment orders + admin panel tests (Step 4) — node --test worker/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { AccountCore, nameKey, PAY_PACKS } from "../src/account.js";

const ADMIN_KEY = "test-admin-key-123";
const ADMIN_HASH = createHash("sha256").update(ADMIN_KEY).digest("hex");

function world(opts = {}) {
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
        now: () => now, rng, iterations: 1000,
        adminKeyHash: opts.noAdmin ? null : ADMIN_HASH,
        callAccount: (key, action, body) => coreFor("acct:" + key).handle(action, body),
        callDirectory: (action, body) => coreFor("directory:main").handle(action, body)
      }));
    }
    return cores.get(doName);
  }
  const api = (name, action, body) =>
    coreFor("acct:" + nameKey(name)).handle(action, { name, ...body });
  const admin = (action, body) => coreFor("directory:main").handle(action, body || {});
  return { api, admin, coreFor, tick: ms => { now += ms; } };
}

async function buyerWithPendingOrder(w) {
  const u = await w.api("Aung Aung", "register", { pin: "1111" });
  assert.equal(u.status, 200);
  const created = await w.api("Aung Aung", "order-create",
    { token: u.token, packId: "pack-3000", method: "kbzpay" });
  assert.equal(created.status, 200);
  assert.match(created.order.code, /^SQ-[A-Z0-9]{6}$/);
  assert.equal(created.order.status, "awaiting_payment");
  assert.equal(created.order.coins, 3000);
  assert.equal(created.order.priceKyat, 5000);
  const slip = await w.api("Aung Aung", "order-submit-slip",
    { token: u.token, code: created.order.code, slipRef: "123456", senderName: "Aung Aung" });
  assert.equal(slip.status, 200);
  assert.equal(slip.order.status, "pending");
  return { u, code: created.order.code };
}

test("order -> slip -> admin approve credits coins once (idempotent)", async () => {
  const w = world();
  const { u, code } = await buyerWithPendingOrder(w);
  const before = await w.api("Aung Aung", "me", { token: u.token });
  assert.equal(before.profile.coins, 500);

  const login = await w.admin("admin-login", { key: ADMIN_KEY });
  assert.equal(login.status, 200);
  assert.ok(login.adminToken);

  const list = await w.admin("admin-orders", { adminToken: login.adminToken, filter: "pending" });
  assert.equal(list.orders.length, 1);
  assert.equal(list.orders[0].code, code);
  assert.equal(list.orders[0].slipRef, "123456");

  const ok = await w.admin("admin-order-approve", { adminToken: login.adminToken, code });
  assert.equal(ok.status, 200);
  assert.equal(ok.order.status, "approved");
  assert.equal(ok.userCoins, 3500);

  /* နှစ်ခါ approve — coin နှစ်ခါ မဝင်ရ */
  const again = await w.admin("admin-order-approve", { adminToken: login.adminToken, code });
  assert.equal(again.status, 200);
  assert.equal(again.already, true);
  const after = await w.api("Aung Aung", "me", { token: u.token });
  assert.equal(after.profile.coins, 3500);

  const mine = await w.api("Aung Aung", "orders-mine", { token: u.token });
  assert.equal(mine.orders[0].status, "approved");

  const stats = await w.admin("admin-stats", { adminToken: login.adminToken });
  assert.equal(stats.stats.accounts, 1);
  assert.equal(stats.stats.approvedKyat, 5000);
  assert.equal(stats.stats.approvedCoins, 3000);
  const audit = await w.admin("admin-audit", { adminToken: login.adminToken });
  assert.ok(audit.audit.some(a => a.action === "order-approved" && a.code === code));
});

test("reject with reason, cancel awaiting, slip validation, pack/method validation", async () => {
  const w = world();
  const u = await w.api("Su Su", "register", { pin: "2222" });
  const badPack = await w.api("Su Su", "order-create",
    { token: u.token, packId: "pack-999", method: "kbzpay" });
  assert.equal(badPack.error, "bad_pack");
  const badMethod = await w.api("Su Su", "order-create",
    { token: u.token, packId: "pack-500", method: "cash" });
  assert.equal(badMethod.error, "bad_method");

  const c1 = await w.api("Su Su", "order-create",
    { token: u.token, packId: "pack-500", method: "wavepay" });
  const badSlip = await w.api("Su Su", "order-submit-slip",
    { token: u.token, code: c1.order.code, slipRef: "12", senderName: "Su" });
  assert.equal(badSlip.error, "bad_slip_ref");
  /* မြန်မာဂဏန်း slip လက်ခံသည် */
  const slip = await w.api("Su Su", "order-submit-slip",
    { token: u.token, code: c1.order.code, slipRef: "၉၈၇၆၅၄", senderName: "Su Su" });
  assert.equal(slip.status, 200);
  assert.equal(slip.order.slipRef, "987654");

  const login = await w.admin("admin-login", { key: ADMIN_KEY });
  const noReason = await w.admin("admin-order-reject",
    { adminToken: login.adminToken, code: c1.order.code, reason: "" });
  assert.equal(noReason.error, "reason_required");
  const rej = await w.admin("admin-order-reject",
    { adminToken: login.adminToken, code: c1.order.code, reason: "ငွေမဝင်သေးပါ" });
  assert.equal(rej.order.status, "rejected");
  assert.equal(rej.order.rejectReason, "ငွေမဝင်သေးပါ");
  const me = await w.api("Su Su", "me", { token: u.token });
  assert.equal(me.profile.coins, 500); /* coin မဝင်ပါ */

  const c2 = await w.api("Su Su", "order-create",
    { token: u.token, packId: "pack-500", method: "kbzpay" });
  const cancel = await w.api("Su Su", "order-cancel", { token: u.token, code: c2.order.code });
  assert.equal(cancel.order.status, "cancelled");
  /* သူများ order ကို slip တင်/ပယ်လို့ မရပါ */
  const other = await w.api("Mg Mg", "register", { pin: "3333" });
  const c3 = await w.api("Su Su", "order-create",
    { token: u.token, packId: "pack-500", method: "kbzpay" });
  const steal = await w.api("Mg Mg", "order-submit-slip",
    { token: other.token, code: c3.order.code, slipRef: "111111", senderName: "Mg" });
  assert.equal(steal.error, "order_not_found");
});

test("admin auth: wrong key lockout, no token, not configured, change key", async () => {
  const w = world();
  const noTok = await w.admin("admin-orders", { adminToken: "x".repeat(40) });
  assert.equal(noTok.error, "bad_admin_token");
  for (let i = 0; i < 5; i++)
    assert.equal((await w.admin("admin-login", { key: "wrong-key-999" })).error, "wrong_admin_key");
  const locked = await w.admin("admin-login", { key: ADMIN_KEY });
  assert.equal(locked.error, "locked");
  w.tick(16 * 60 * 1000);
  const login = await w.admin("admin-login", { key: ADMIN_KEY });
  assert.equal(login.status, 200);

  const short = await w.admin("admin-change-key",
    { adminToken: login.adminToken, newKey: "short" });
  assert.equal(short.error, "admin_key_short");
  const changed = await w.admin("admin-change-key",
    { adminToken: login.adminToken, newKey: "brand-new-admin-key-42" });
  assert.equal(changed.status, 200);
  /* session အဟောင်း ပယ်ဖျက်ပြီး key အဟောင်း မရတော့ပါ */
  assert.equal((await w.admin("admin-orders", { adminToken: login.adminToken })).error,
    "bad_admin_token");
  assert.equal((await w.admin("admin-login", { key: ADMIN_KEY })).error, "wrong_admin_key");
  assert.equal((await w.admin("admin-login", { key: "brand-new-admin-key-42" })).status, 200);

  const w2 = world({ noAdmin: true });
  assert.equal((await w2.admin("admin-login", { key: ADMIN_KEY })).error,
    "admin_not_configured");
});

test("admin user search + coin adjust logged and idempotent, floor at zero", async () => {
  const w = world();
  await w.api("Aung Aung", "register", { pin: "1111" });
  const login = await w.admin("admin-login", { key: ADMIN_KEY });
  const found = await w.admin("admin-user-search",
    { adminToken: login.adminToken, query: "aung" });
  assert.equal(found.users.length, 1);
  assert.equal(found.users[0].coins, 500);

  const adj = await w.admin("admin-coin-adjust", { adminToken: login.adminToken,
    target: "Aung Aung", delta: 1000, reason: "promo", ref: "promo-1" });
  assert.equal(adj.coins, 1500);
  const dup = await w.admin("admin-coin-adjust", { adminToken: login.adminToken,
    target: "Aung Aung", delta: 1000, reason: "promo", ref: "promo-1" });
  assert.equal(dup.already, true);
  assert.equal(dup.coins, 1500);
  const neg = await w.admin("admin-coin-adjust", { adminToken: login.adminToken,
    target: "Aung Aung", delta: -99999, reason: "clawback", ref: "claw-1" });
  assert.equal(neg.coins, 0);
  const audit = await w.admin("admin-audit", { adminToken: login.adminToken });
  assert.equal(audit.audit.filter(a => a.action === "coin-adjust").length, 2);
});

test("question reports aggregate from sync; duplicate slip flagged; open-order cap", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const b = await w.api("Su Su", "register", { pin: "2222" });
  await w.api("Aung Aung", "sync", { token: a.token,
    profile: { ...a.profile, reported: [7, 42] } });
  w.tick(2000);
  await w.api("Su Su", "sync", { token: b.token,
    profile: { ...b.profile, reported: [7] } });
  const login = await w.admin("admin-login", { key: ADMIN_KEY });
  const reps = await w.admin("admin-reports", { adminToken: login.adminToken });
  const q7 = reps.reports.find(r => r.id === 7);
  assert.equal(q7.count, 2);
  assert.ok(q7.question);
  assert.deepEqual(q7.reporters.sort(), ["Aung Aung", "Su Su"]);

  /* slip တူရင် duplicateSlip အမှတ်အသား */
  const o1 = await w.api("Aung Aung", "order-create",
    { token: a.token, packId: "pack-500", method: "kbzpay" });
  await w.api("Aung Aung", "order-submit-slip",
    { token: a.token, code: o1.order.code, slipRef: "555555", senderName: "Aung" });
  const o2 = await w.api("Su Su", "order-create",
    { token: b.token, packId: "pack-500", method: "kbzpay" });
  const s2 = await w.api("Su Su", "order-submit-slip",
    { token: b.token, code: o2.order.code, slipRef: "555555", senderName: "Su" });
  assert.equal(s2.order.duplicateSlip, true);

  /* open order ၃ ခုထက် ပိုမရ */
  await w.api("Aung Aung", "order-create", { token: a.token, packId: "pack-500", method: "kbzpay" });
  await w.api("Aung Aung", "order-create", { token: a.token, packId: "pack-500", method: "kbzpay" });
  const fourth = await w.api("Aung Aung", "order-create",
    { token: a.token, packId: "pack-500", method: "kbzpay" });
  assert.equal(fourth.error, "too_many_open_orders");

  assert.equal(PAY_PACKS.length, 4);
  assert.equal(PAY_PACKS[3].coins, 20000);
});
