import { WebSocket, type WebSocketServer } from "ws";

export function startHeartbeat(
  hub: WebSocketServer,
  intervalMs = 30_000
) {
  const waiting = new WeakSet<WebSocket>();

  const timer = setInterval(() => {
    for (const client of hub.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;

      if (waiting.has(client)) {
        client.terminate();
        continue;
      }

      waiting.add(client);

      client.once("pong", () => {
        waiting.delete(client);
      });

      try {
        client.ping();
      } catch {
        client.terminate();
      }
    }
  }, intervalMs);

  timer.unref();

  const stop = () => clearInterval(timer);

  hub.once("close", stop);

  return stop;
}