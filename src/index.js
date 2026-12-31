export class GameRoom {
  constructor(state) {
    this.state = state;
    this.sessions = new Map();
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Boldmate GameRoom OK", { status: 200 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const id = crypto.randomUUID();
    const name = url.searchParams.get("name") || "Player";
    this.sessions.set(id, { ws: server, name });
    this.broadcast({ type: "players", players: [...this.sessions.values()].map(s => s.name), count: this.sessions.size });
    server.send(JSON.stringify({ type: "welcome", id, count: this.sessions.size }));
    server.addEventListener("message", (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { data = { type: "message", text: String(event.data) }; }
      data.from = id;
      data.name = name;
      this.broadcast(data, id);
    });
    const close = () => {
      this.sessions.delete(id);
      this.broadcast({ type: "players", players: [...this.sessions.values()].map(s => s.name), count: this.sessions.size });
    };
    server.addEventListener("close", close);
    server.addEventListener("error", close);
    return new Response(null, { status: 101, webSocket: client });
  }
  broadcast(data, exceptId) {
    const text = JSON.stringify(data);
    for (const [id, s] of this.sessions) {
      if (id === exceptId) continue;
      try { s.ws.send(text); } catch {}
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response("Boldmate Game Server OK", { status: 200 });
    }
    const room = url.searchParams.get("room") || url.pathname.replace("/", "") || "main";
    const id = env.ROOMS.idFromName(room);
    const stub = env.ROOMS.get(id);
    return stub.fetch(request);
  }
};
