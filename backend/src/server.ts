import { createServer } from "node:http";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { createPrismaClient } from "./db/prisma.js";
import {
  simulateDemoBall,
  startSimulator
} from "./modules/cricket/simulator.js";

const server = createServer(app);

const db = createPrismaClient(env.DATABASE_URL);

let stopSimulator: (() => Promise<void>) | undefined;

let closing = false;

server.listen(env.PORT, () => {
  console.log(`Krikbuzz API listening on port ${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);

  if (!closing && env.NODE_ENV !== "test") {
    stopSimulator = startSimulator(() => simulateDemoBall(db));
  }
});

async function shutdown() {
  if (closing) return;

  closing = true;

  server.close();

  await stopSimulator?.();

  await db.$disconnect();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);