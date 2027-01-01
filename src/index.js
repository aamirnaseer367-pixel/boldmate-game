export class GameRoom {
  constructor(state, env) { this.sessions = new Map(); }
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket only", { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const id = crypto.randomUUID();
    let name = "Guest";
    this.sessions.set(id, { ws: server, name });
    server.addEventListener("message", (e) => {
      try {
        const d = JSON.parse(e.data);
        if (d.type === "join") {
          name = d.name || name;
          this.sessions.set(id, { ws: server, name });
          server.send(JSON.stringify({ type: "welcome", id, name }));
          this.broadcast({ type: "players", players: [...this.sessions.values()].map(s => s.name) });
        } else this.broadcast({ ...d, from: name }, id);
      } catch {}
    });
    const close = () => { this.sessions.delete(id); this.broadcast({ type: "players", players: [...this.sessions.values()].map(s => s.name) }); };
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
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/" || url.pathname === "/health") return new Response("Boldmate Game Server OK", { headers: cors });
    if (url.pathname === "/zai") {
      const b = await request.json();
      const r = await fetch("https://api.z.ai/api/paas/v4/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + b.key },
        body: JSON.stringify({ model: "glm-4-flash-250414", messages: [
          { role: "system", content: "آپ اردو میں جواب دیں۔ بندے کو آپ کہیں، تم نہ کہیں۔ Roman Urdu میں جواب صرف تب دیں جب بندہ خود کہے۔ ایک سیر تقریباً 933 گرام، ایک تولہ تقریباً 11.66 گرام ہوتا ہے۔" },
          { role: "user", content: b.question }
        ] })
      });
      return new Response(await r.text(), { status: r.status, headers: { ...cors, "Content-Type": "application/json" } });
    }
    const room = url.searchParams.get("room") || "main";
    const id = env.ROOMS.idFromName(room);
    const stub = env.ROOMS.get(id);
    return stub.fetch(request);
  }
};
