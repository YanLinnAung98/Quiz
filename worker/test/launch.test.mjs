// v31 launch: client error log + admin backup export tests
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { AccountCore } from "../src/account.js";

function harness() {
  const store = new Map();
  let now = 1700000000000;
  let seed = 123456789;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const adminKeyHash = createHash("sha256").update("test-admin-key-123").digest("hex");
  const core = new AccountCore({
    get: async k => store.get(k),
    put: async (k, v) => { store.set(k, v); },
    delete: async k => { store.delete(k); }
  }, { now: () => now, rng, iterations: 1000, adminKeyHash });
  return { core, store, tick: ms => { now += ms; } };
}

test("client-error dedupes, truncates, caps and needs no account", async () => {
  const h = harness();
  const body = { message: "boom ".repeat(100), source: "app.js", line: 42,
    version: "v31", ua: "android", name: "ShouldNotStore" };
  assert.equal((await h.core.handle("client-error", body)).status, 200);
  assert.equal((await h.core.handle("client-error", body)).status, 200);
  const dir = h.store.get("directory");
  assert.equal(dir.clientErrors.length, 1);
  assert.equal(dir.clientErrors[0].count, 2);
  assert.ok(dir.clientErrors[0].message.length <= 220);
  assert.ok(!JSON.stringify(dir.clientErrors).includes("ShouldNotStore"));
  for (let i = 0; i < 150; i++)
    await h.core.handle("client-error", { message: "e" + i, source: "x.js", line: i });
  assert.ok(h.store.get("directory").clientErrors.length <= 100);
});

test("admin-errors + admin-export are admin-gated and strip secrets", async () => {
  const h = harness();
  await h.core.handle("client-error", { message: "kaboom", source: "live.js", line: 7 });
  assert.notEqual((await h.core.handle("admin-errors", {})).status, 200);
  assert.notEqual((await h.core.handle("admin-export", {})).status, 200);
  const login = await h.core.handle("admin-login", { key: "test-admin-key-123" });
  assert.equal(login.status, 200);
  const token = login.adminToken || login.token;
  assert.ok(token);
  const errs = await h.core.handle("admin-errors", { adminToken: token });
  assert.equal(errs.status, 200);
  assert.equal(errs.errors[0].message, "kaboom");
  const exp = await h.core.handle("admin-export", { adminToken: token });
  assert.equal(exp.status, 200);
  assert.ok(exp.backup.index !== undefined);
  const raw = JSON.stringify(exp);
  assert.ok(!raw.includes("keyHash"));
  assert.ok(!raw.includes(token));
});

test("CAS: parallel register same name -> one wins; parallel wrong PIN locks", async () => {
  const store = new Map();
  let seed = 555;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const core = new AccountCore({
    get: async k => store.has(k) ? structuredClone(store.get(k)) : undefined,
    put: async (k, v) => { store.set(k, structuredClone(v)); },
    delete: async k => { store.delete(k); }
  }, { rng, iterations: 1000 });
  const [a, b] = await Promise.all([
    core.handle("register", { name: "Race", pin: "1111" }),
    core.handle("register", { name: "Race", pin: "2222" })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  const winnerPin = a.status === 200 ? "1111" : "2222";
  const bad = await Promise.all(Array.from({ length: 8 }, () =>
    core.handle("login", { name: "Race", pin: "9999" })));
  assert.ok(bad.some(r => r.status === 429), "lockout must engage under parallel fails");
  const locked = await core.handle("login", { name: "Race", pin: winnerPin });
  assert.equal(locked.status, 429);
});
