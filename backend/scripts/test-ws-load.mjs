import console from "node:console";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import process from "node:process";
import { setTimeout as wait } from "node:timers/promises";
import { URL } from "node:url";
import { WebSocket } from "ws";

const origin = new URL(
  process.argv[2] ?? "http://127.0.0.1:4000"
).origin;

const clientCount = 50;
const ballCount = 5;

const sockets = [];
const receipts = [];
const latest = new Map();

let failure;

async function latestSeq() {
  const response = await globalThis.fetch(
    origin + "/api/matches/demo",
    {
      signal: globalThis.AbortSignal.timeout(10_000)
    }
  );

  if (!response.ok) {
    throw new Error(
      `Match API returned ${response.status}`
    );
  }

  const { match } = await response.json();

  if (
    !Number.isSafeInteger(match?.lastSeq) ||
    match.lastSeq < 0
  ) {
    throw new Error("Invalid match sequence");
  }

  return match.lastSeq;
}

function connect(id, since) {
  const url = new URL("/ws", origin);

  url.protocol =
    url.protocol === "https:" ? "wss:" : "ws:";

  url.search = `?matchId=demo&since=${since}`;

  const socket = new WebSocket(url, {
    handshakeTimeout: 10_000
  });

  sockets.push(socket);

  socket.on("error", error => {
    failure ??= new Error(
      `Fan ${id}: ${error.message}`
    );
  });

  socket.on("close", code => {
    failure ??= new Error(
      `Fan ${id} disconnected (${code})`
    );
  });

  socket.on("message", data => {
    const receivedAt = Date.now();

    try {
      const ball = JSON.parse(data.toString());

      if (ball.type !== "ball") return;

      if (
        ball.matchId !== "demo" ||
        !Number.isSafeInteger(ball.seq)
      ) {
        throw new Error("Invalid ball event");
      }

      receipts.push({
        clientId: id,
        seq: ball.seq,
        createdAt: ball.createdAt,
        receivedAt
      });

      latest.set(id, ball.seq);
    } catch (error) {
      failure ??= error;
    }
  });

  return once(socket, "open");
}

async function waitForAll(seq, timeoutMs) {
  const deadline = Date.now() + timeoutMs;

  while (true) {
    if (failure) throw failure;

    const ready = [...latest.values()]
      .filter(n => n >= seq).length;

    if (ready === clientCount) return;

    if (Date.now() >= deadline) {
      throw new Error(
        `Only ${ready}/${clientCount} fans reached seq ${seq}`
      );
    }

    await wait(25);
  }
}

async function run() {
  const since = await latestSeq();

  await Promise.all(
    Array.from(
      { length: clientCount },
      (_, i) => connect(i + 1, since)
    )
  );

  console.log("Connected 50/50 fans");

  await waitForAll(
    (await latestSeq()) + 1,
    15_000
  );

  const first = (await latestSeq()) + 1;
  const last = first + ballCount - 1;

  console.log(
    `Recording sequences ${first} through ${last}`
  );

  await waitForAll(last, 25_000);

  const events = receipts.filter(
    r => r.seq >= first && r.seq <= last
  );

  const report = {
    origin,
    clientCount,
    first,
    last,
    events
  };

  await mkdir("logs", {
    recursive: true
  });

  await writeFile(
    "logs/ws-load.json",
    JSON.stringify(report, null, 2)
  );

  console.log(
    `Recorded ${events.length} receipts. Expected ${clientCount * ballCount}.`
  );

  console.log("Saved logs/ws-load.json");
}

try {
  await run();
} catch (error) {
  console.error("Load test failed:", error.message);

  process.exitCode = 1;
} finally {
  for (const socket of sockets) {
    socket.terminate();
  }
}