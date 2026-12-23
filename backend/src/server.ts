import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { app, getDatabase } from "./app.js";
import { env } from "./config/env.js";
import {
  simulateDemoBall,
  startSimulator
} from "./modules/cricket/simulator.js";
import { parseSince } from "./modules/matches/ball-history.js";

const server = createServer(app);
const db = getDatabase();

const hub = new WebSocketServer({
  noServer: true,
  maxPayload: 16 * 1024,
  perMessageDeflate: false
});

let stopSimulator: (() => Promise<void>) | undefined;
let closing = false;

server.on("upgrade", (request, socket, head) => {
  socket.on("error", () => socket.destroy());

  function reject(status: string) {
    socket.end(
      `HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`
    );
  }

  if (closing) {
    return reject("503 Service Unavailable");
  }

  const [path, ...query] = (request.url ?? "").split("?");

  if (path !== "/ws") {
    return reject("404 Not Found");
  }

  const params = new URLSearchParams(query.join("?"));

  const ids = params.getAll("matchId");
  const cursors = params.getAll("since");

  const matchId = ids[0];

  if (
    !matchId?.trim() ||
    ids.length !== 1 ||
    cursors.length > 1
  ) {
    return reject("400 Bad Request");
  }

  let since: number;

  try {
    since = parseSince(cursors[0]);
  } catch {
    return reject("400 Bad Request");
  }

  hub.handleUpgrade(request, socket, head, (client) => {
    client.on("error", (error) => {
      console.error("[ws] Client error:", error.message);
    });

    console.log("[ws] Connected", {
      matchId,
      since
    });
  });
});

server.listen(env.PORT, () => {
  console.log(`Krikbuzz API listening on port ${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);

  if (!closing && env.NODE_ENV !== "test") {
    stopSimulator = startSimulator(
      () => simulateDemoBall(db)
    );
  }
});

async function shutdown() {
  if (closing) return;

  closing = true;

  server.close();
  hub.close();

  for (const client of hub.clients) {
    client.terminate();
  }

  await stopSimulator?.();
  await db.$disconnect();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);