import {
  createCommentaryBuffer
} from "./modules/ai/commentary-buffer.js";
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

const server = createServer((req, res) => {
  if (closing) {
    res.writeHead(503, { Connection: "close" });
    res.end();
    return;
  }

  app(req, res);
});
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
let stopping: Promise<void> | undefined;
const pending = new Set<Promise<unknown>>();

function track<T>(work: PromiseLike<T>) {
  const task = Promise.resolve(work);

  pending.add(task);

  const remove = () => pending.delete(task);

  void task.then(remove, remove);

  return task;
}
let recovery: Promise<void> | undefined;

const recoveryTimer = setInterval(() => {
  if (closing || recovery) return;

  recovery = matchRooms
    .recoverMissed(db)
   .catch(() => {
  console.error("[ws] Recovery failed");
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
   const match = await track(
  db.match.findUnique({
    where: { id: matchId },
    select: { id: true }
  })
);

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
    client.on("error", () => {
      console.error("[ws] Client error");
    });

   void track(matchRooms.joinWithReplay(db, matchId, client, since))
  .then(() => {
    if (params.get("sync") === "1" && client.readyState === client.OPEN) {
      client.send(JSON.stringify({ type: "synced", matchId }));
    }
  })
  .catch(() => {
    console.error("[ws] Replay failed");
    client.close(1011, "Replay failed");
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
    saveAndPublishCommentary(db, job, result),
  createCommentaryBuffer()
);
    stopSummary = startSummaryWorker(db);
  stopSimulator = startSimulator(() =>
    simulateDemoBall(db)
  );
}
});

async function drain() {
  closing = true;

  console.info("[shutdown] Draining");

  clearInterval(recoveryTimer);
  stopHeartbeat();

  const httpDone = new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });

  const wsDone = new Promise<void>((resolve, reject) => {
    hub.close(error => error ? reject(error) : resolve());
  });

  for (const client of hub.clients) {
    client.close(1001, "Server restarting");
  }

  const forceClose = setTimeout(() => {
    for (const client of hub.clients) {
      client.terminate();
    }
  }, 2000);

  const stops = [
    stopSimulator,
    stopScoring,
    stopCommentary,
    stopSummary
  ];

  const results = await Promise.allSettled([
    httpDone,
    wsDone,
    recovery,
    ...pending,
    ...stops.map(async stop => stop?.())
  ]);

  clearTimeout(forceClose);

  await db.$disconnect();

  if (results.some(result => result.status === "rejected")) {
    throw new Error("Shutdown incomplete");
  }

  console.info("[shutdown] Complete");
}

function shutdown() {
  return stopping ??= drain();
}

function onSignal() {
  if (stopping) return;

  const deadline = setTimeout(() => {
    console.error("[shutdown] Timed out");
    process.exit(1);
  }, 15_000);

  void shutdown()
    .then(() => clearTimeout(deadline))
    .catch(() => {
      console.error("[shutdown] Cleanup failed");
      process.exitCode = 1;
      deadline.unref();
    });
}

process.on("SIGINT", onSignal);
process.on("SIGTERM", onSignal);

export { server, shutdown };