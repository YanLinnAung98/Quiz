// v28 profile photo tests — upload validation, directory payloads,
// block hides photo, report + admin remove, rate limit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AccountCore, nameKey, decodeAvatarJpeg } from "../src/account.js";

const JPEG_256 = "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KKKACiiigAooooAKKKKACiiigAooooAKKKKACvPPiH/yGoP+vZf/AEJq9Drzz4h/8hqD/r2X/wBCaurB/wAQ9zh7/fF6M5eiiivWPvQooooAKKKKACiiigDb8Gf8jLZ/8D/9AavUK8v8Gf8AIy2f/A//AEBq9Qry8b8a9D4fiX/eo/4V+bCiiiuM+eCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACvPPiH/wAhqD/r2X/0Jq9Drzz4h/8AIag/69l/9CaurB/xD3OHv98Xozl6KKK9Y+9CiiigAooooAKKKKANvwZ/yMtn/wAD/wDQGr1CvL/Bn/Iy2f8AwP8A9AavUK8vG/GvQ+H4l/3qP+FfmwooorjPngooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigArzz4h/8hqD/r2X/wBCavQ688+If/Iag/69l/8AQmrqwf8AEPc4e/3xejOXooor1j70KKKKACiiigAooooA2/Bn/Iy2f/A//QGr1CvL/Bn/ACMtn/wP/wBAavUK8vG/GvQ+H4l/3qP+FfmwooorjPngooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigArzz4h/8AIag/69l/9CavQ688+If/ACGoP+vZf/Qmrqwf8Q9zh7/fF6M5eiiivWPvQooooA//2Q==";
const JPEG_128 = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBAUEBAYFBQUGBgYHCQ4JCQgICRINDQoOFRIWFhUSFBQXGiEcFxgfGRQUHScdHyIjJSUlFhwpLCgkKyEkJST/2wBDAQYGBgkICREJCREkGBQYJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCT/wAARCACAAIADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDySiiivkj+hQooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD//2Q==";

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
        now: () => now, rng, iterations: 1000,
        callAccount: (key, action, body) => coreFor("acct:" + key).handle(action, body),
        callDirectory: (action, body) => coreFor("directory:main").handle(action, body),
        adminKeyHash: null
      }));
    }
    return cores.get(doName);
  }
  const api = (name, action, body) =>
    coreFor("acct:" + nameKey(name)).handle(action, { name, ...body });
  const admin = (action, body) => coreFor("directory:main").handle(action, body);
  return { api, admin, coreFor, tick: ms => { now += ms; } };
}

test("jpeg validator: exact 256 only, rejects png/text/oversize", () => {
  const ok = decodeAvatarJpeg(JPEG_256);
  assert.equal(ok.width, 256); assert.equal(ok.height, 256);
  assert.ok(ok.bytes <= 32768);
  assert.equal(decodeAvatarJpeg(JPEG_128), null);
  assert.equal(decodeAvatarJpeg(Buffer.from("not an image").toString("base64")), null);
  assert.equal(decodeAvatarJpeg(""), null);
  assert.equal(decodeAvatarJpeg(JPEG_256 + "A".repeat(60000)), null);
});

test("upload -> profile meta + directory/friends payloads + avatar-get; sync cannot forge", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const b = await w.api("Su Su", "register", { pin: "2222" });
  const bad = await w.api("Aung Aung", "avatar-set", { token: a.token, jpegBase64: JPEG_128 });
  assert.equal(bad.error, "bad_avatar");
  const up = await w.api("Aung Aung", "avatar-set",
    { token: a.token, jpegBase64: "data:image/jpeg;base64," + JPEG_256 });
  assert.equal(up.status, 200);
  assert.ok(up.avatarVersion > 0);
  assert.match(up.avatarUrl, /^\/avatar\/Aung%20Aung\?v=/);
  assert.equal(up.profile.avatarVersion, up.avatarVersion);
  assert.equal(up.profile.jpegBase64, undefined); /* photo not in synced profile */

  const got = await w.api("Aung Aung", "avatar-get", {});
  assert.equal(got.status, 200);
  assert.equal(got.jpegBase64, JPEG_256);
  assert.equal(got.version, up.avatarVersion);

  /* sync with forged avatarVersion is ignored (server-owned meta) */
  w.tick(2000);
  const prof = structuredClone((await w.api("Aung Aung", "me", { token: a.token })).profile);
  prof.avatarVersion = 999;
  const synced = await w.api("Aung Aung", "sync", { token: a.token, profile: prof });
  assert.equal(synced.profile.avatarVersion, up.avatarVersion);

  const found = await w.api("Su Su", "friends-search", { token: b.token, query: "Aung" });
  assert.equal(found.results[0].avatarVersion, up.avatarVersion);
  assert.match(found.results[0].avatarUrl, /v=/);

  await w.api("Su Su", "friend-request", { token: b.token, target: "Aung Aung" });
  await w.api("Aung Aung", "friend-respond", { token: a.token, from: "Su Su", accept: true });
  const state = await w.api("Su Su", "friends-state", { token: b.token });
  assert.equal(state.friends[0].avatarVersion, up.avatarVersion);

  /* block hides the photo in the blocker's list */
  await w.api("Su Su", "friend-block", { token: b.token, target: "Aung Aung" });
  const blockedState = await w.api("Su Su", "friends-state", { token: b.token });
  assert.equal(blockedState.blocked[0].avatarVersion, 0);
  assert.equal(blockedState.blocked[0].avatarUrl, null);
  const searchAfterBlock = await w.api("Aung Aung", "friends-search",
    { token: a.token, query: "Su Su" });
  assert.equal(searchAfterBlock.results.length, 0);
});

test("rate limit, remove, report dedupe, admin remove + audit", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const b = await w.api("Su Su", "register", { pin: "2222" });
  const c = await w.api("Ko Ko", "register", { pin: "3333" });
  await w.api("Aung Aung", "avatar-set", { token: a.token, jpegBase64: JPEG_256 });
  const tooSoon = await w.api("Aung Aung", "avatar-set", { token: a.token, jpegBase64: JPEG_256 });
  assert.equal(tooSoon.error, "avatar_rate_limit");
  for (let i = 0; i < 4; i++) {
    w.tick(11000);
    const r = await w.api("Aung Aung", "avatar-set", { token: a.token, jpegBase64: JPEG_256 });
    assert.equal(r.status, 200);
  }
  w.tick(11000);
  const sixth = await w.api("Aung Aung", "avatar-set", { token: a.token, jpegBase64: JPEG_256 });
  assert.equal(sixth.error, "avatar_rate_limit"); /* 5/hour cap */

  const rep1 = await w.api("Su Su", "avatar-report",
    { token: b.token, target: "Aung Aung", reason: "မသင့်တော်သောပုံ" });
  assert.equal(rep1.count, 1);
  const repDup = await w.api("Su Su", "avatar-report",
    { token: b.token, target: "Aung Aung", reason: "again" });
  assert.equal(repDup.count, 1); /* same reporter once per version */
  const rep2 = await w.api("Ko Ko", "avatar-report",
    { token: c.token, target: "Aung Aung", reason: "spam" });
  assert.equal(rep2.count, 2);
  const selfRep = await w.api("Aung Aung", "avatar-report",
    { token: a.token, target: "Aung Aung" });
  assert.equal(selfRep.error, "bad_target");

  /* admin: set key via env-hash path is covered in payment tests; here use
     directory core with a rotated key hash by direct login after change */
  const dir = w.coreFor("directory:main");
  dir.adminKeyHash = await (async () => {
    const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("admin-secret-1"));
    return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, "0")).join("");
  })();
  const login = await w.admin("admin-login", { key: "admin-secret-1" });
  assert.equal(login.status, 200);
  const reports = await w.admin("admin-avatar-reports", { adminToken: login.adminToken });
  assert.equal(reports.reports.length, 1);
  assert.equal(reports.reports[0].count, 2);
  assert.match(reports.reports[0].avatarUrl, /\/avatar\//);
  const removed = await w.admin("admin-avatar-remove",
    { adminToken: login.adminToken, target: "Aung Aung" });
  assert.equal(removed.ok, true);
  assert.equal(removed.hadAvatar, true);
  const got = await w.api("Aung Aung", "avatar-get", {});
  assert.equal(got.status, 404);
  const me = await w.api("Aung Aung", "me", { token: a.token });
  assert.equal(me.profile.avatarVersion, 0);
  const reportsAfter = await w.admin("admin-avatar-reports", { adminToken: login.adminToken });
  assert.equal(reportsAfter.reports.length, 0);
  const audit = await w.admin("admin-audit", { adminToken: login.adminToken });
  assert.ok(audit.audit.some(x => x.action === "avatar-removed"));
  const stats = await w.admin("admin-stats", { adminToken: login.adminToken });
  assert.equal(stats.stats.avatars, 0);
});

test("user remove clears photo + reports; guest/no-token cannot upload", async () => {
  const w = world();
  const a = await w.api("Aung Aung", "register", { pin: "1111" });
  const noTok = await w.api("Aung Aung", "avatar-set", { token: "x".repeat(64), jpegBase64: JPEG_256 });
  assert.equal(noTok.error, "bad_token");
  await w.api("Aung Aung", "avatar-set", { token: a.token, jpegBase64: JPEG_256 });
  const rm = await w.api("Aung Aung", "avatar-remove", { token: a.token });
  assert.equal(rm.avatarVersion, 0);
  assert.equal((await w.api("Aung Aung", "avatar-get", {})).status, 404);
  const found = await w.api("Aung Aung", "friends-search", { token: a.token, query: "Aung" });
  assert.equal(found.results.length, 0); /* self excluded */
});
