import test from "node:test";
import assert from "node:assert/strict";
import { AccountCore } from "../src/account.js";
import { RoomGame } from "../src/game.js";

const QUESTIONS = Array.from({length:30},(_,i)=>({id:i+1,q:"Q"+i,correct:"C"+i,
  wrong:["W1","W2","W3"],category:"သိပ္ပံ",difficulty:"easy",explanation:"E"}));
function harness(pushFetch) {
  const stores = new Map();
  const getStore = key => {
    if (!stores.has(key)) stores.set(key, new Map());
    const m = stores.get(key);
    return { get: async k => m.get(k), put: async (k,v)=>{m.set(k,structuredClone(v));} };
  };
  const cores = new Map();
  const getCore = key => {
    if (!cores.has(key)) cores.set(key, new AccountCore(getStore(key), {
      iterations: 1000, pushFetch,
      callAccount: (k, action, body) => getCore("acct:" + k).handle(action, body),
      callDirectory: (action, body) => getCore("directory:main").handle(action, body) }));
    return cores.get(key);
  };
  return { getCore, stores };
}
async function register(h, name) {
  const r = await h.getCore("acct:"+name.toLowerCase()).handle("register",
    {name, pin:"1234", profile:{coins:1000, character:"taikpon"}});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r;
}

test("room reservation: unique codes, lookup auto mode, not found", async () => {
  const h = harness(); const a = await register(h, "RoomHost");
  const core = h.getCore("acct:roomhost");
  const codes = new Set();
  for (let i=0;i<30;i++) {
    const r = await core.handle("room-create",
      {name:"RoomHost", token:a.token, mode: i%2?"duel":"survival", bots:true});
    assert.equal(r.status, 200); assert.equal(codes.has(r.code), false);
    codes.add(r.code);
    const look = await core.handle("room-lookup", {name:"Guest", code:r.code});
    assert.equal(look.mode, i%2?"duel":"survival");
  }
  const missing = await core.handle("room-lookup", {name:"Guest", code:"ZZZZZZ"});
  assert.equal(missing.status, 404);
});

test("match stats: idempotent, token verified, sync cannot forge", async () => {
  const h = harness(); const a = await register(h, "DuelA");
  const core = h.getCore("acct:duela");
  const bad = await core.handle("int-match-result",
    {name:"DuelA", token:"x".repeat(40), ref:"match:R:1:duel", mode:"duel", private:true, outcome:"win"});
  assert.equal(bad.status, 401);
  const win = {name:"DuelA", token:a.token, ref:"match:R:1:duel", mode:"duel", private:true, outcome:"win"};
  let r = await core.handle("int-match-result", win);
  assert.equal(r.serverStats.duelWins, 1);
  assert.equal(r.serverStats.privateWins, 1);
  r = await core.handle("int-match-result", win); /* duplicate ref */
  assert.equal(r.already, true);
  assert.equal(r.serverStats.duelWins, 1);
  r = await core.handle("int-match-result",
    {name:"DuelA", token:a.token, ref:"match:R:2:duel", mode:"duel", private:true, outcome:"draw"});
  assert.equal(r.serverStats.duelDraws, 1);
  /* forged sync ignored */
  const prof = structuredClone(r.profile || {});
  const me = await core.handle("me", {name:"DuelA", token:a.token});
  const forged = structuredClone(me.profile);
  forged.serverStats = {duelWins:999, privateWins:999};
  await core.handle("sync", {name:"DuelA", token:a.token, profile:forged});
  const me2 = await core.handle("me", {name:"DuelA", token:a.token});
  assert.equal(me2.profile.serverStats.duelWins, 1);
  assert.equal(me2.profile.serverStats.privateWins, 1);
});

test("RoomGame duel finish records both account players once", async () => {
  const sent = [];
  let now = 1000000; const timers = [];
  const game = new RoomGame({ questions: QUESTIONS, now:()=>now,
    schedule:(fn,ms)=>{const t={fn,at:now+ms};timers.push(t);return t;},
    cancel:t=>{const i=timers.indexOf(t); if(i>=0)timers.splice(i,1);}, random:()=>0.1,
    send:(c,m)=>sent.push([c.id,m]),
    onMatchResult:r=>sent.push(["RESULT",r]) });
  game.configureRoom({code:"DUEL01", mode:"duel", bots:false});
  game.join({}, {name:"A", char:"taikpon", token:"ta",
    account:{name:"DuelA", token:"t".repeat(40)}});
  game.join({}, {name:"B", char:"acheik", token:"tb",
    account:{name:"DuelB", token:"u".repeat(40)}});
  game.startPrivate(game.clients.get(game.seats[0])); /* host start -> lobby */
  /* run timers until question, answer correctly for a only */
  for (let step=0; step<40 && game.phase!=="champion"; step++) {
    const due = timers.splice(0).sort((x,y)=>x.at-y.at);
    for (const t of due) { now=t.at; t.fn(); }
    if (game.phase==="question" && game.current) {
      const [ca, cb] = game.seats.map(id => game.clients.get(id));
      game.choose(ca, game.current.correct);
      game.choose(cb, (game.current.correct+1)%4);
    }
  }
  assert.equal(game.phase, "champion");
  const results = sent.filter(x=>x[0]==="RESULT");
  assert.equal(results.length, 1);
  assert.equal(results[0][1].participants.length, 2);
  assert.equal(results[0][1].participants.find(p=>p.name==="DuelA").outcome, "win");
  assert.equal(results[0][1].participants.find(p=>p.name==="DuelB").outcome, "lose");
});

test("season board aggregates current month only", async () => {
  const h = harness(); await register(h, "SeasonA"); await register(h, "SeasonB");
  const dir = h.getCore("directory:main");
  const today = new Date(Date.now()+6.5*3600*1000).toISOString().slice(0,10);
  const month = today.slice(0,7);
  const d = await dir._dirLoad();
  d.tournament = { days: {
    [month+"-01"]: { attempts: { seasona:{status:"done",score:1000,correct:5,finishedAt:1} } },
    [today]: { attempts: {
      seasona:{status:"done",score:2000,correct:8,finishedAt:2},
      seasonb:{status:"done",score:500,correct:2,finishedAt:3} } },
    "2000-01-01": { attempts: { seasonb:{status:"done",score:9999,correct:10,finishedAt:1} } }
  }};
  await dir._dirSave(d);
  const board = dir._tourSeasonBoard(d, today, "seasona");
  assert.equal(board.month, month);
  assert.equal(board.rows[0].name, "SeasonA");
  assert.equal(board.rows[0].score, month+"-01"===today ? 2000 : 3000);
  assert.equal(board.me.days, month+"-01"===today ? 1 : 2);
});

test("push: subscribe validation, config hides private, encrypted send decrypts", async () => {
  const sent = [];
  const h = harness(async (url, opts) => { sent.push({url, opts}); return {status:201}; });
  const a = await register(h, "PushA");
  const core = h.getCore("acct:pusha");
  const cfg = await core.handle("push-config", {name:"PushA", token:a.token});
  assert.equal(cfg.status, 200);
  assert.ok(cfg.publicKey);
  assert.equal(JSON.stringify(cfg).includes("private"), false);
  /* generate a real UA subscription keypair */
  const ua = await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"}, true, ["deriveBits"]);
  const uaPub = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const b64 = b => Buffer.from(b).toString("base64url");
  const sub = { endpoint:"https://push.example.com/sub/1",
    keys:{ p256dh:b64(uaPub), auth:b64(auth) } };
  let r = await core.handle("push-subscribe", {name:"PushA", token:a.token, subscription:sub});
  assert.equal(r.status, 200);
  r = await core.handle("push-subscribe", {name:"PushA", token:a.token,
    subscription:{endpoint:"http://insecure.example.com/x", keys:sub.keys}});
  assert.equal(r.status, 400);
  r = await core.handle("int-push-notify",
    {name:"PushA", title:"စမ်းသပ်မှု", body:"hello", url:"./#friends", tag:"t"});
  assert.equal(r.sent, 1);
  assert.equal(sent.length, 1);
  assert.match(sent[0].opts.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
  /* decrypt aes128gcm payload */
  const payload = new Uint8Array(sent[0].opts.body);
  const salt = payload.slice(0,16);
  const idlen = payload[20];
  const asPub = payload.slice(21, 21+idlen);
  const cipher = payload.slice(21+idlen);
  const asKey = await crypto.subtle.importKey("raw", asPub,
    {name:"ECDH",namedCurve:"P-256"}, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits(
    {name:"ECDH", public:asKey}, ua.privateKey, 256));
  const hkdf = async (ikm, saltIn, info, len) => {
    const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits(
      {name:"HKDF", hash:"SHA-256", salt:saltIn, info}, key, len*8));
  };
  const enc = new TextEncoder();
  const info = new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPub, ...asPub]);
  const ikm = await hkdf(secret, auth, info, 32);
  const cek = await hkdf(ikm, salt, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, enc.encode("Content-Encoding: nonce\0"), 12);
  const cekKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt(
    {name:"AES-GCM", iv:nonce}, cekKey, cipher));
  assert.equal(plain[plain.length-1], 0x02);
  const msg = JSON.parse(new TextDecoder().decode(plain.slice(0,-1)));
  assert.equal(msg.title, "စမ်းသပ်မှု");
  /* unsubscribe */
  r = await core.handle("push-unsubscribe", {name:"PushA", token:a.token, endpoint:sub.endpoint});
  assert.equal(r.subscriptions, 0);
});

test("friend request triggers push to target", async () => {
  const sent = [];
  const h = harness(async (url, opts) => { sent.push({url,opts}); return {status:201}; });
  const a = await register(h, "FriendA"); const b = await register(h, "FriendB");
  const coreB = h.getCore("acct:friendb");
  const ua = await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"}, true, ["deriveBits"]);
  const uaPub = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
  const b64 = x => Buffer.from(x).toString("base64url");
  await coreB.handle("push-subscribe", {name:"FriendB", token:b.token, subscription:{
    endpoint:"https://push.example.com/sub/b",
    keys:{p256dh:b64(uaPub), auth:b64(crypto.getRandomValues(new Uint8Array(16)))}}});
  const r = await h.getCore("acct:frienda").handle("friend-request",
    {name:"FriendA", token:a.token, target:"FriendB"});
  assert.equal(r.status, 200);
  assert.equal(sent.length, 1);
});
