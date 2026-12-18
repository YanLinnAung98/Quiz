// ရွှေဉာဏ်စမ်း Live server — Cloudflare Worker + Durable Object (room တစ်ခု "main")
// Deploy လုပ်ပုံကို worker/README.md တွင် ကြည့်ပါ။
import { RoomGame } from "./game.js";

export class QuizRoom {
  constructor(state, env) {
    this.state = state;
    this.game = new RoomGame({
      send: (client, msg) => {
        try { client.conn.ws.send(JSON.stringify(msg)); } catch (e) { /* ပိတ်သွားသော socket */ }
      }
    });
  }
  async fetch(request) {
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, game: "shwequiz-live", room: "main" });
    }
    if (url.pathname === "/ws" || url.pathname === "/") {
      const id = env.QUIZ_ROOM.idFromName("main");
      return env.QUIZ_ROOM.get(id).fetch(request);
    }
    return new Response("Not found", { status: 404 });
  }
};
