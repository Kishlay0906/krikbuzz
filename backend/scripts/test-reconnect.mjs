import assert from "node:assert/strict";
import console from "node:console";
import { once } from "node:events";
import process from "node:process";
import { setTimeout as wait } from "node:timers/promises";
import { URL } from "node:url";
import { WebSocket } from "ws";

const url = new URL(process.env.DATABASE_URL);
const name = process.env.AUTH_TEST_DB;

assert.equal(process.env.NODE_ENV, "test");

assert.ok(
  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
);

assert.ok(name?.startsWith("krikbuzz_test_"));

assert.equal(url.pathname, "/" + name);

process.env.PORT = "43128";

await import("../dist/scripts/seed-demo.js");

const { getDatabase } = await import("../dist/app.js");

const { simulateDemoBall } = await import(
  "../dist/modules/cricket/simulator.js"
);

const { server, shutdown } = await import(
  "../dist/server.js"
);

const db = getDatabase();

const received = [];

async function session(missed, abrupt) {
  const since = received.at(-1)?.seq ?? 0;

  for (let i = 0; i < missed; i++) {
    await simulateDemoBall(db);
  }

  const fan = new WebSocket(
    `ws://127.0.0.1:43128/ws?matchId=demo&since=${since}`,
    {
      handshakeTimeout: 5000
    }
  );

  let failure;

  fan.on("error", error => {
    failure = error;
  });

  fan.on("message", data => {
    const event = JSON.parse(data.toString());

    if (event.type === "ball") {
      received.push(event);
    }
  });

  async function expectThrough(target) {
    const deadline = Date.now() + 5000;

    while (received.length < target) {
      if (failure) throw failure;

      assert.equal(
        fan.readyState,
        WebSocket.OPEN,
        "Unexpected disconnect"
      );

      assert.ok(
        Date.now() < deadline,
        `Timed out waiting for seq ${target}`
      );

      await wait(10);
    }

    assert.equal(received.length, target);

    assert.equal(
      received.at(-1)?.seq ?? 0,
      target
    );
  }

  try {
    await once(fan, "open");

    await expectThrough(since + missed);

    await simulateDemoBall(db);

    await expectThrough(since + missed + 1);

    const closed = once(fan, "close");

    if (abrupt) {
      fan.terminate();
    } else {
      fan.close(1000);
    }

    await closed;

    console.log(
      `PASS since=${since} missed=${missed} last=${received.at(-1).seq}`
    );
  } finally {
    fan.terminate();
  }
}

try {
  if (!server.listening) {
    await once(server, "listening");
  }

  await session(0, true);

  await session(3, false);

  await session(0, true);

  await session(104, false);

  const rows = await db.delivery.findMany({
    where: {
      matchId: "demo"
    },
    orderBy: {
      seq: "asc"
    }
  });

  assert.equal(rows.length, 111);

  assert.deepEqual(
    received.map(b => b.seq),
    rows.map((_, i) => i + 1)
  );

  const expected = rows.map(row => ({
    type: "ball",
    ...row
  }));

  assert.deepEqual(
    received,
    JSON.parse(JSON.stringify(expected))
  );

  console.log(
    "PASS 3 reconnects, 111 ordered balls, all matched PostgreSQL"
  );
} finally {
  await shutdown();
}