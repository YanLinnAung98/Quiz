// Account + server coin ledger tests — node --test worker/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccountCore, sanitizeProfile, clampSync, defaultProfile } from "../src/account.js";

function harness() {
  const store = new Map();
  let now = 1700000000000;
  let seed = 987654321;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const core = new AccountCore({
    get: async k => store.get(k),
    put: async (k, v) => { store.set(k, v); },
    delete: async k => { store.delete(k); }
  }, { now: () => now, rng, iterations: 1000 });
  return { core, store, tick: ms => { now += ms; } };
}

test("register -> recovery code once, duplicate name rejected, login works", async () => {
  const h = harness();
  const r = await h.core.register({ name: "Yan", pin: "1234" });
  assert.equal(r.status, 200);
  assert.match(r.recoveryCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(r.profile.coins, 500);
  assert.ok(r.token.length >= 32);
  const dup = await h.core.register({ name: "Yan", pin: "9999" });
  assert.equal(dup.status, 409);
  const login = await h.core.login({ name: "Yan", pin: "1234" });
  assert.equal(login.status, 200);
  assert.equal(login.profile.name, "Yan");
  /* raw PIN / token storage ထဲ မပါ */
  const raw = JSON.stringify([...h.store.values()]);
  assert.ok(!raw.includes(r.token));
  assert.ok(!raw.includes(r.recoveryCode.replace(/-/g, "")));
});

test("wrong PIN rejected + lockout after 5 fails", async () => {
  const h = harness();
  await h.core.register({ name: "Aye", pin: "4321" });
  for (let i = 0; i < 5; i++) {
    const bad = await h.core.login({ name: "Aye", pin: "0000" });
    assert.equal(bad.status, 401);
  }
  const locked = await h.core.login({ name: "Aye", pin: "4321" });
  assert.equal(locked.status, 429);
  h.tick(16 * 60 * 1000);
  const ok = await h.core.login({ name: "Aye", pin: "4321" });
  assert.equal(ok.status, 200);
});

test("guest migration capped, sync clamps coin gain/loss + hourly ledger", async () => {
  const h = harness();
  const guest = defaultProfile("Ko");
  guest.coins = 999999; guest.xp = 999999; guest.games = 50;
  const r = await h.core.register({ name: "Ko", pin: "1111", profile: guest });
  assert.equal(r.profile.coins, 6000);        /* v36 migration cap */
  assert.equal(r.profile.xp, 6000);
  assert.equal(r.profile.games, 50);

  h.tick(2000);
  const p = { ...r.profile, coins: r.profile.coins + 100000, xp: 0, games: 0 };
  const s1 = await h.core.sync({ name: "Ko", token: r.token, profile: p, why: "test" });
  assert.equal(s1.status, 200);
  assert.equal(s1.coinDelta, 5500);           /* v36 per-sync gain cap */
  assert.equal(s1.profile.xp, 6000);         /* monotonic — မလျော့ */
  assert.equal(s1.profile.games, 50);
  assert.ok(s1.clamped.includes("coins"));

  /* throttle — ချက်ချင်း ထပ် sync ရင် profile အဟောင်း ပြန်ပေး */
  const s2 = await h.core.sync({ name: "Ko", token: r.token, profile: p });
  assert.equal(s2.throttled, true);

  /* တစ်နာရီအတွင်း gain cap ၁၂,၀၀၀ (v31 launch tightening) */
  let coins = s1.profile.coins;
  for (let i = 0; i < 4; i++) {
    h.tick(2000);
    const s = await h.core.sync({ name: "Ko", token: r.token,
      profile: { ...s1.profile, coins: coins + 6000 } });
    coins = s.profile.coins;
  }
  assert.equal(coins, 6000 + 12000);         /* register ledger 20000 က gain မဟုတ်... */
});

test("sync requires valid token; logout revokes session", async () => {
  const h = harness();
  const r = await h.core.register({ name: "Su", pin: "2222" });
  const bad = await h.core.sync({ name: "Su", token: "x".repeat(64), profile: r.profile });
  assert.equal(bad.status, 401);
  const me = await h.core.me({ name: "Su", token: r.token });
  assert.equal(me.status, 200);
  await h.core.logout({ name: "Su", token: r.token });
  const after = await h.core.me({ name: "Su", token: r.token });
  assert.equal(after.status, 401);
});

test("recover with code resets PIN, rotates code, kills old sessions", async () => {
  const h = harness();
  const r = await h.core.register({ name: "Moe", pin: "3333" });
  const bad = await h.core.recover({ name: "Moe", recoveryCode: "AAAA-BBBB-CCCC", newPin: "4444" });
  assert.equal(bad.status, 401);
  const rec = await h.core.recover({ name: "Moe", recoveryCode: r.recoveryCode, newPin: "4444" });
  assert.equal(rec.status, 200);
  assert.notEqual(rec.recoveryCode, r.recoveryCode);
  const oldSession = await h.core.me({ name: "Moe", token: r.token });
  assert.equal(oldSession.status, 401);
  const oldPin = await h.core.login({ name: "Moe", pin: "3333" });
  assert.equal(oldPin.status, 401);
  const newPin = await h.core.login({ name: "Moe", pin: "4444" });
  assert.equal(newPin.status, 200);
  /* code အဟောင်း ထပ်သုံးမရ */
  const reuse = await h.core.recover({ name: "Moe", recoveryCode: r.recoveryCode, newPin: "5555" });
  assert.equal(reuse.status, 401);
});

test("Burmese digit PIN + bad inputs", async () => {
  const h = harness();
  const r = await h.core.register({ name: "ရန်", pin: "၁၂၃၄" });
  assert.equal(r.status, 200);
  const login = await h.core.login({ name: "ရန်", pin: "1234" });
  assert.equal(login.status, 200);
  assert.equal((await h.core.register({ name: "x", pin: "1234" })).status, 400);
  assert.equal((await h.core.register({ name: "Good Name", pin: "12" })).status, 400);
  assert.equal((await h.core.login({ name: "Nobody", pin: "1234" })).status, 404);
});

test("sanitize strips unknown cosmetics/fields, clampSync owned cap", () => {
  const prev = defaultProfile("T");
  const dirty = { ...prev, coins: "abc", ownedCosmetics: ["frame-gold", "hack-item", "sparkle", "podium-gold", "frame-jade"],
                  equippedCosmetic: "hack-item", character: "dragon", evil: "<script>" };
  const clean = sanitizeProfile(dirty, prev);
  assert.equal(clean.coins, 0);
  assert.ok(!clean.ownedCosmetics.includes("hack-item"));
  assert.equal(clean.equippedCosmetic, null);
  assert.equal(clean.character, "taikpon");
  assert.equal(clean.evil, undefined);
  const { profile, clamped } = clampSync(prev, clean, [], Date.now());
  assert.ok(profile.ownedCosmetics.length <= 3);   /* တစ်ကြိမ် အသစ် ၃ ခုသာ */
  assert.ok(clamped.includes("ownedCosmetics"));
});
