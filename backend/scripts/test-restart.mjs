import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import console from "node:console";
import { once } from "node:events";
import process from "node:process";
import { setTimeout as wait } from "node:timers/promises";
import { URL } from "node:url";
import { createPrismaClient } from "../dist/db/prisma.js";
import { readBallsSince } from "../dist/modules/matches/ball-history.js";

const url = new URL(process.env.DATABASE_URL);
const name = process.env.AUTH_TEST_DB;

assert.ok(
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
);

assert.ok(name?.startsWith("krikbuzz_test_"));
assert.equal(url.pathname, "/" + name);

execFileSync(process.execPath, ["dist/scripts/seed-demo.js"], {
  stdio: "inherit"
});

const db = createPrismaClient(url.href);

const snapshot = () =>
  db.match.findUniqueOrThrow({
    where: { id: "demo" }
  });

async function runUntil(seq) {
  const server = spawn(process.execPath, ["dist/server.js"], {
    env: {
  ...process.env,
  NODE_ENV: "development",
  PORT: "43127",
  GEMINI_API_KEY: ""
},
    stdio: "inherit"
  });

  const exited = once(server, "exit");

  try {
    const deadline = Date.now() + 20000;

    while (Date.now() < deadline) {
      assert.equal(
        server.exitCode,
        null,
        "Server stopped unexpectedly"
      );

            const job = await db.backgroundJob.findUnique({
        where: {
          jobKey: `commentary:demo:${seq}`
        }
      });

      if (job?.status === "succeeded") {
        assert.equal(job.result?.source, "fallback");

        const ball = await db.delivery.findUniqueOrThrow({
          where: {
            matchId_seq: {
              matchId: "demo",
              seq
            }
          }
        });

        assert.ok(ball.commentary?.trim());

        console.log(
          `PASS commentary seq=${seq} ${ball.commentary}`
        );

        return;
      
      }

      await wait(100);
    }

    assert.fail(
  "Timed out waiting for commentary on delivery " + seq
);
  } finally {
    server.kill("SIGKILL");
    await exited;
  }
}

try {
  await runUntil(2);

  const before = await snapshot();
  const saved = await readBallsSince(db, "demo", 0);

  assert.equal(saved.length, before.lastSeq);
  assert.equal(before.status, "live");

  await runUntil(before.lastSeq + 1);

  const after = await snapshot();
  const all = await readBallsSince(db, "demo", 0);

  const missed = await readBallsSince(
    db,
    "demo",
    before.lastSeq
  );

  assert.deepEqual(all.slice(0, saved.length), saved);

  assert.equal(
    missed[0]?.seq,
    before.lastSeq + 1
  );

  assert.deepEqual(missed, all.slice(saved.length));

  assert.equal(after.cycleId, before.cycleId);
  assert.equal(after.innings, before.innings);
  assert.equal(after.lastSeq, all.length);

  all.forEach((ball, index) => {
    assert.equal(ball.seq, index + 1);
  });

  const runs = missed.reduce(
    (n, b) => n + b.batRuns + b.extras,
    0
  );

  assert.equal(after.runs, before.runs + runs);

  assert.equal(
    after.wickets,
    before.wickets + missed.filter(b => b.wicket).length
  );

  assert.equal(
    after.legalBalls,
    before.legalBalls + missed.filter(b => b.isLegal).length
  );

  console.log(
    `PASS: restart recovery ${before.lastSeq} -> ${missed[0].seq}`
  );
} finally {
  await db.$disconnect();
}