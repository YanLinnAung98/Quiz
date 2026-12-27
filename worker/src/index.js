// ရွှေဉာဏ်စမ်း Live server — Cloudflare Worker + Durable Object (room တစ်ခု "main")
// Account (Step 1): /account/* POST endpoint များ — account တစ်ခုချင်းစီကို
// သီးခြား AccountStore DO ထဲ သိမ်းသည် (DO name = "acct:" + nameKey)။
// Deploy လုပ်ပုံကို worker/README.md တွင် ကြည့်ပါ။
import { RoomGame } from "./game.js";
import { AccountCore, nameKey, validName } from "./account.js";

export class QuizRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.game = new RoomGame({
      send: (client, msg) => {
        try { client.conn.ws.send(JSON.stringify(msg)); } catch (e) { /* ပိတ်သွားသော socket */ }
      },
      /* v30: record duel/private result in each player's account DO;
         the account DO verifies the session token + idempotent ref */
      onMatchResult: result => {
        if (!env.ACCOUNT_STORE) return;
        for (const part of result.participants) {
          const stub = env.ACCOUNT_STORE.get(
            env.ACCOUNT_STORE.idFromName("acct:" + nameKey(part.name)));
          stub.fetch(new Request("https://internal/internal/int-match-result", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: part.name, token: part.token,
              ref: result.ref, mode: result.mode, private: result.private,
              outcome: part.outcome })
          })).catch(() => {});
        }
      },
      /* v36: live prize credited in the winner's account DO
         (token-verified, idempotent ref, sync-race guarded) */
      onPrize: prize => {
        if (!env.ACCOUNT_STORE) return;
        const stub = env.ACCOUNT_STORE.get(
          env.ACCOUNT_STORE.idFromName("acct:" + nameKey(prize.name)));
        stub.fetch(new Request("https://internal/internal/int-credit", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: prize.name, token: prize.token,
            amount: prize.amount, ref: prize.ref, why: "live-prize",
            guardSyncGain: true })
        })).catch(() => {});
      }
    });
  }
  async fetch(request) {
    /* v30: private room mode/bots come from the server reservation
       registry (directory DO), not from client URL params. Unreserved
       codes are rejected when the account store is deployed. */
    try {
      const u = new URL(request.url);
      const room = (u.searchParams.get("room") || "").toUpperCase();
      if (room && !this.game.room.configured) {
        if (this.env.ACCOUNT_STORE) {
          const stub = this.env.ACCOUNT_STORE.get(
            this.env.ACCOUNT_STORE.idFromName("directory:main"));
          const resp = await stub.fetch(new Request(
            "https://internal/internal/dir-room-lookup", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ code: room }) }));
          let data = {};
          try { data = await resp.json(); } catch (e) {}
          if (resp.status !== 200 || !data.code)
            return Response.json({ ok: false, error: "room_not_found" }, { status: 404 });
          this.game.configureRoom({ code: room, mode: data.mode, bots: data.bots });
        } else {
          this.game.configureRoom({ code: room,
            mode: u.searchParams.get("mode"), bots: u.searchParams.get("bots") });
        }
      }
    } catch (e) { /* main room */ }
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("ရွှေဉာဏ်စမ်း Live room — WebSocket ဖြင့်သာ ချိတ်ဆက်ပါ", { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ clientId: null });
    return new Response(null, { status: 101, webSocket: client });
  }
  _conn(ws) {
    if (!ws._sqConn) {
      const att = ws.deserializeAttachment() || {};
      ws._sqConn = { ws, clientId: att.clientId || null };
    }
    return ws._sqConn;
  }
  async webSocketMessage(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    const conn = this._conn(ws);
    this.game.handle(conn, msg);
    ws.serializeAttachment({ clientId: conn.clientId });
  }
  async webSocketClose(ws) {
    this.game.disconnect(this._conn(ws));
  }
  async webSocketError(ws) {
    this.game.disconnect(this._conn(ws));
  }
}

/* Account တစ်ခုအတွက် DO တစ်ခု — storage ထဲ "account" key တစ်ခုသာ။
   Step 2: directory/challenge များအတွက် "directory:main" DO တစ်ခု
   ထပ်သုံးသည် (class/binding အတူတူပဲ၊ deploy binding အသစ် မလို)။
   Internal action (int- / dir- ) များကို DO အချင်းချင်းသာ stub fetch
   ဖြင့် ခေါ်ပြီး public route က allowlist ဖြင့် ပိတ်ထားသည်။ */
export class AccountStore {
  constructor(state, env) {
    this.state = state;
    const callDO = async (doName, action, body) => {
      if (!env.ACCOUNT_STORE) return { status: 501, error: "friends_not_deployed" };
      const stub = env.ACCOUNT_STORE.get(env.ACCOUNT_STORE.idFromName(doName));
      const resp = await stub.fetch(new Request("https://internal/internal/" + action, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body || {})
      }));
      let data = {};
      try { data = await resp.json(); } catch (e) { /* ignore */ }
      data.status = resp.status;
      return data;
    };
    this.core = new AccountCore({
      get: k => state.storage.get(k),
      put: (k, v) => state.storage.put(k, v),
      delete: k => state.storage.delete(k)
    }, {
      callAccount: (key, action, body) => callDO("acct:" + key, action, body),
      callDirectory: (action, body) => callDO("directory:main", action, body),
      /* Step 4 admin — env မှာ SHA-256 hash သာ (raw key မထားရ)။
         wrangler secret put ADMIN_KEY_HASH သို့မဟုတ် deploy vars ဖြင့် ထည့်ပါ။
         မထည့်ထားရင် admin login ပိတ်ထားသည် (admin_not_configured)။ */
      adminKeyHash: (env && env.ADMIN_KEY_HASH) || null
    });
  }
  async fetch(request) {
    const url = new URL(request.url);
    const action = url.pathname.split("/").pop();
    let body = {};
    try { body = await request.json(); } catch (e) { /* body မပါ */ }
    const result = await this.core.handle(action, body);
    const { status, ...rest } = result;
    return Response.json({ ok: status === 200, ...rest }, { status });
  }
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};
function withCors(resp) {
  const h = new Headers(resp.headers);
  Object.entries(CORS).forEach(([k, v]) => h.set(k, v));
  return new Response(resp.body, { status: resp.status, headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    /* v31: reject oversized bodies before JSON parsing (avatar JSON
       is the largest legit payload, ~45KB base64). */
    if (request.method === "POST") {
      const len = Number(request.headers.get("Content-Length") || 0);
      if (len > 262144)
        return withCors(Response.json({ ok: false, error: "body_too_large" },
          { status: 413 }));
    }
    if (url.pathname === "/health") {
      return Response.json({ ok: true, game: "shwequiz-live", room: "main",
        account: !!env.ACCOUNT_STORE, friends: !!env.ACCOUNT_STORE,
        payment: !!env.ACCOUNT_STORE, adminEnv: !!env.ADMIN_KEY_HASH,
        privateRooms: true, duel: true, avatar: !!env.ACCOUNT_STORE,
        tournament: !!env.ACCOUNT_STORE, rooms: !!env.ACCOUNT_STORE,
        push: !!env.ACCOUNT_STORE, season: !!env.ACCOUNT_STORE,
        matchStats: !!env.ACCOUNT_STORE, errorLog: !!env.ACCOUNT_STORE,
        backupExport: !!env.ACCOUNT_STORE,
        accountDelete: !!env.ACCOUNT_STORE, chatReport: !!env.ACCOUNT_STORE,
        analytics: !!env.ACCOUNT_STORE, questionReview: !!env.ACCOUNT_STORE,
        version: "v36" });
    }
    if (url.pathname.startsWith("/account/")) {
      if (request.method === "OPTIONS")
        return new Response(null, { status: 204, headers: CORS });
      if (request.method !== "POST")
        return withCors(Response.json({ ok: false, error: "method" }, { status: 405 }));
      if (!env.ACCOUNT_STORE)
        return withCors(Response.json({ ok: false, error: "account_not_deployed" }, { status: 501 }));
      /* v31: client error reports go to the directory DO, no account
         name required (guests included); payload is sanitised there. */
      if (url.pathname === "/account/client-error") {
        const id = env.ACCOUNT_STORE.idFromName("directory:main");
        return withCors(await env.ACCOUNT_STORE.get(id).fetch(request));
      }
      /* v36 PII-free analytics + public excluded-question list go to
         the directory DO; no account name required (guests included) */
      if (url.pathname === "/account/analytics" ||
          url.pathname === "/account/question-excluded") {
        const id = env.ACCOUNT_STORE.idFromName("directory:main");
        if (url.pathname === "/account/question-excluded") {
          return withCors(await env.ACCOUNT_STORE.get(id).fetch(new Request(
            "https://internal/internal/dir-question-excluded", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: "{}" })));
        }
        return withCors(await env.ACCOUNT_STORE.get(id).fetch(request));
      }
      /* public action allowlist — int- / dir-  internal များကို အပြင်က ခေါ်မရပါ */
      const action = url.pathname.split("/").pop();
      const PUBLIC_ACTIONS = ["register", "login", "recover", "me", "sync", "logout",
        "friends-search", "friends-state", "friend-request", "friend-respond",
        "friend-remove", "friend-block", "friend-unblock", "notifications",
        "challenge-create", "challenge-play", "challenge-submit", "challenge-decline",
        "live-invite-create", "live-invite-redeem",
        "tournament-board", "tournament-start", "tournament-answer",
        "room-create", "room-lookup",
        "push-config", "push-subscribe", "push-unsubscribe",
        "order-create", "order-submit-slip", "order-cancel", "orders-mine",
        "avatar-set", "avatar-remove", "avatar-report",
        "account-delete", "chat-report"];
      if (!PUBLIC_ACTIONS.includes(action))
        return withCors(Response.json({ ok: false, error: "unknown_action" }, { status: 404 }));
      let body = {};
      try { body = await request.clone().json(); } catch (e) { /* အောက်မှာ စစ်မည် */ }
      if (!validName(body && body.name))
        return withCors(Response.json({ ok: false, error: "bad_name" }, { status: 400 }));
      const id = env.ACCOUNT_STORE.idFromName("acct:" + nameKey(body.name));
      return withCors(await env.ACCOUNT_STORE.get(id).fetch(request));
    }
    if (url.pathname.startsWith("/avatar/")) {
      /* v28 profile photo: GET /avatar/<name>?v=<version> — versioned URL is
         immutable-cacheable; stale version redirects to the current one. */
      if (request.method === "OPTIONS")
        return new Response(null, { status: 204, headers: CORS });
      if (request.method !== "GET" && request.method !== "HEAD")
        return withCors(Response.json({ ok: false, error: "method" }, { status: 405 }));
      if (!env.ACCOUNT_STORE)
        return withCors(Response.json({ ok: false, error: "account_not_deployed" }, { status: 501 }));
      let name = "";
      try { name = decodeURIComponent(url.pathname.slice("/avatar/".length)); } catch (e) {}
      if (!validName(name))
        return withCors(Response.json({ ok: false, error: "bad_name" }, { status: 400 }));
      const id = env.ACCOUNT_STORE.idFromName("acct:" + nameKey(name));
      const resp = await env.ACCOUNT_STORE.get(id).fetch(new Request(
        "https://internal/internal/avatar-get", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name })
        }));
      let data = {};
      try { data = await resp.json(); } catch (e) { /* ignore */ }
      if (resp.status !== 200 || !data.jpegBase64)
        return withCors(Response.json({ ok: false, error: "avatar_not_found" },
          { status: 404, headers: { "Cache-Control": "no-store" } }));
      const wantV = url.searchParams.get("v");
      if (wantV && Number(wantV) !== data.version) {
        return new Response(null, { status: 302, headers: {
          ...CORS, Location: "/avatar/" + encodeURIComponent(name) + "?v=" + data.version,
          "Cache-Control": "no-store" } });
      }
      const bin = atob(data.jpegBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Response(request.method === "HEAD" ? null : bytes, {
        status: 200,
        headers: { ...CORS, "Content-Type": "image/jpeg",
          "Content-Length": String(bytes.length),
          "Cache-Control": wantV
            ? "public, max-age=31536000, immutable"
            : "public, max-age=300",
          ETag: '"avatar-' + data.version + '"' }
      });
    }
    if (url.pathname.startsWith("/admin/")) {
      if (request.method === "OPTIONS")
        return new Response(null, { status: 204, headers: CORS });
      if (request.method !== "POST")
        return withCors(Response.json({ ok: false, error: "method" }, { status: 405 }));
      if (!env.ACCOUNT_STORE)
        return withCors(Response.json({ ok: false, error: "account_not_deployed" }, { status: 501 }));
      const action = url.pathname.split("/").pop();
      const ADMIN_ACTIONS = ["admin-login", "admin-logout", "admin-change-key",
        "admin-orders", "admin-order-approve", "admin-order-reject",
        "admin-user-search", "admin-coin-adjust", "admin-reports",
        "admin-stats", "admin-audit", "admin-avatar-reports", "admin-avatar-remove",
        "admin-errors", "admin-export", "admin-chat-reports",
        "admin-chat-report-review", "admin-question-review", "admin-analytics"];
      if (!ADMIN_ACTIONS.includes(action))
        return withCors(Response.json({ ok: false, error: "unknown_action" }, { status: 404 }));
      /* admin action အားလုံး directory DO ထဲမှာ လုပ်သည် (key/session စစ်ဆေးမှု အပါအဝင်) */
      const id = env.ACCOUNT_STORE.idFromName("directory:main");
      return withCors(await env.ACCOUNT_STORE.get(id).fetch(request));
    }
    if (url.pathname === "/ws" || url.pathname === "/") {
      /* v27: ?room=CODE -> its own Durable Object instance (private room /
         1v1 duel); no room param -> public main room as before */
      const room = (url.searchParams.get("room") || "").toUpperCase();
      const name = /^[A-Z0-9]{4,8}$/.test(room) ? "room:" + room : "main";
      const id = env.QUIZ_ROOM.idFromName(name);
      return env.QUIZ_ROOM.get(id).fetch(request);
    }
    return new Response("Not found", { status: 404 });
  }
};
