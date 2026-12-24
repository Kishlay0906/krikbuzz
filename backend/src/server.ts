import { isAllowedOrigin } from "./middleware/origin.js";
import { startSummaryWorker } from "./modules/ai/innings-summary-worker.js";
import {
  startCommentaryWorker
} from "./modules/ai/commentary-worker.js";

import {
  saveAndPublishCommentary
} from "./modules/ai/publish-commentary.js";
import { startScoringWorker } from "./modules/predictions/settlement.js";
import { startHeartbeat } from "./realtime/heartbeat.js";
import { matchRooms } from "./realtime/match-rooms.js";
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
const stopHeartbeat = startHeartbeat(hub);
let stopSimulator: (() => Promise<void>) | undefined;
let stopScoring: (() => Promise<void>) | undefined;
let stopCommentary: (() => Promise<void>) | undefined;
let stopSummary: (() => Promise<void>) | undefined;
let closing = false;
let recovery: Promise<void> | undefined;

const recoveryTimer = setInterval(() => {
  if (closing || recovery) return;

  recovery = matchRooms
    .recoverMissed(db)
    .catch(error => {
      console.error("[ws] Recovery failed", error);
    })
    .finally(() => {
      recovery = undefined;
    });
}, 500);

recoveryTimer.unref();
server.on("upgrade", async (request, socket, head) => {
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
      if (!isAllowedOrigin(request.headers.origin)) {
    return reject("403 Forbidden");
  }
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
  try {
    const match = await db.match.findUnique({
      where: { id: matchId },
      select: { id: true }
    });

    if (!match) {
      return reject("404 Not Found");
    }
  } catch {
    return reject("503 Service Unavailable");
  }

  if (socket.destroyed) return;

  if (closing) {
    return reject("503 Service Unavailable");
  }

  hub.handleUpgrade(request, socket, head, (client) => {
    client.on("error", (error) => {
      console.error("[ws] Client error:", error.message);
    });

          void matchRooms
      .joinWithReplay(db, matchId, client, since)
      .catch(error => {
        console.error("[ws] Replay failed", {
          matchId,
          since,
          error
        });

        client.close(1011, "Replay failed");
      });

    console.log("[ws] Connected", {
      matchId,
      since,
      viewers: matchRooms.size(matchId)
    });
  });
});

server.listen(env.PORT, () => {
  console.log(`Krikbuzz API listening on port ${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);

 if (!closing && env.NODE_ENV !== "test") {
  stopScoring = startScoringWorker(db);

  stopCommentary = startCommentaryWorker(
    db,
    (job, result) =>
      saveAndPublishCommentary(db, job, result)
  );
    stopSummary = startSummaryWorker(db);
  stopSimulator = startSimulator(() =>
    simulateDemoBall(db)
  );
}
});

async function shutdown() {
  if (closing) return;

  closing = true;

     clearInterval(recoveryTimer);

  stopHeartbeat();

  server.close();

  hub.close();

  for (const client of hub.clients) {
    client.terminate();
  }
  await Promise.all([
    stopSimulator?.(),
    stopScoring?.(),
    stopCommentary?.(),
    stopSummary?.()
  ]);
  await recovery;
  await db.$disconnect();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

export { server, shutdown };