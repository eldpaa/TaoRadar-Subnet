import { handleFeedback, handleHealth, handleReport, handleSubnets, type Handler } from "./http-handlers.js";

const PORT = Number(process.env.API_PORT ?? 3001);

const routes: Record<string, { method: string; handler: Handler }> = {
  "/api/subnets": { method: "GET", handler: handleSubnets },
  "/api/report": { method: "GET", handler: handleReport },
  "/api/feedback": { method: "POST", handler: handleFeedback },
  "/api/health": { method: "GET", handler: handleHealth },
};

const server = Bun.serve({
  port: PORT,
  // A cold report can take 30s+ (RPC + Desearch + Chutes); Bun's default idle timeout is 10s.
  idleTimeout: 120,
  async fetch(request) {
    const route = routes[new URL(request.url).pathname];
    if (!route) return Response.json({ error: "Not found" }, { status: 404 });
    if (request.method !== route.method) {
      return Response.json({ error: "Method not allowed" }, { status: 405, headers: { Allow: route.method } });
    }
    try {
      return await route.handler(request);
    } catch {
      return Response.json({ error: "Internal error" }, { status: 500 });
    }
  },
});

console.log(`Waskita dev API listening on http://localhost:${server.port}`);
