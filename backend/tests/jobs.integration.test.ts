import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { WebSocket, WebSocketServer } from "ws";
import { matchRooms } from "../src/realtime/match-rooms.js";
import { settleNextOver } from "../src/modules/predictions/settlement.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "../src/app.js";

import {
  claimJob,
  completeJob,
  enqueueJob
} from "../src/jobs/job-queue.js";

describe.runIf(process.env.RUN_DB_TESTS === "1")("job queue", () => {
  let db: ReturnType<typeof getDatabase>;

  beforeAll(() => {
    const name = process.env.AUTH_TEST_DB;
    const url = process.env.DATABASE_URL;

    if (
      !url ||
      !name?.startsWith("krikbuzz_test_") ||
      new URL(url).pathname !== "/" + name
    ) {
      throw new Error("Expected an isolated test database");
    }

    db = getDatabase();
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  it("gives one job to only one worker", async () => {
    const add = () =>
      enqueueJob(db, "scoreOver", "score:1", {
        over: 1
      });

    expect(await add()).toBe(true);
    expect(await add()).toBe(false);

    const jobs = await Promise.all([
      claimJob(db, "scoreOver"),
      claimJob(db, "scoreOver")
    ]);

    const [winner] = jobs.filter(job => job !== null);

    expect(jobs.filter(Boolean)).toHaveLength(1);

    if (!winner) {
      throw new Error("Missing job");
    }

    await completeJob(db, winner);

    expect(await claimJob(db, "scoreOver")).toBeNull();
  });

  it("reclaims an expired lease and rejects the original worker", async () => {
    await enqueueJob(db, "scoreOver", "score:2", {
      over: 2
    });

    const first = await claimJob(db, "scoreOver");

    if (!first) {
      throw new Error("Missing first claim");
    }

    await db.backgroundJob.update({
      where: {
        jobKey: first.jobKey
      },
      data: {
        leaseUntil: new Date(0)
      }
    });

    const second = await claimJob(db, "scoreOver");

    if (!second) {
      throw new Error("Missing retry");
    }

    expect(second.attempts).toBe(2);

    expect(second.leaseToken).not.toBe(first.leaseToken);

    await expect(
      completeJob(db, first)
    ).rejects.toThrow("Job lease lost");

    await completeJob(db, second);
  });

  it("stops retrying after the last attempt expires", async () => {
    const jobKey = "score:3";

    await db.backgroundJob.create({
      data: {
        jobKey,
        type: "scoreOver",
        payload: {},
        maxAttempts: 1
      }
    });

    expect(
      await claimJob(db, "scoreOver")
    ).not.toBeNull();

    await db.backgroundJob.update({
      where: {
        jobKey
      },
      data: {
        leaseUntil: new Date(0)
      }
    });

    expect(
      await claimJob(db, "scoreOver")
    ).toBeNull();

    const row = await db.backgroundJob.findUniqueOrThrow({
      where: {
        jobKey
      }
    });

    expect(row.status).toBe("failed");
  });
    it("sends settled rankings to both fans in the correct room", async () => {
    const matchId = randomUUID();

    const key = {
      matchId,
      cycleId: 1,
      innings: 1,
      over: 1
    };

    await db.match.create({
      data: {
        id: matchId,
        homeTeam: "India",
        awayTeam: "Australia",
        oversPerInnings: 5,
        overs: {
          create: {
            cycleId: 1,
            innings: 1,
            number: 1,
            status: "closed",
            legalBalls: 6,
            totalRuns: 8
          }
        }
      }
    });

    const fan = await db.user.create({
      data: {
        name: "Fan",
        email: `${randomUUID()}@example.test`,
        passwordHash: "unused"
      }
    });

    await db.prediction.create({
      data: {
        ...key,
        userId: fan.id,
        bucket: "medium"
      }
    });

    await enqueueJob(
      db,
      "scoreOver",
      `score:${matchId}:1:1:1`,
      key
    );

    const hub = new WebSocketServer({
      host: "127.0.0.1",
      port: 0
    });

    await once(hub, "listening");

    try {
      const address = hub.address();

      if (!address || typeof address === "string") {
        throw new Error("Missing port");
      }

      const url = `ws://127.0.0.1:${address.port}`;

      async function connect(room: string) {
        const incoming = once(hub, "connection");

        const socket = new WebSocket(url);

        const messages: unknown[] = [];

        socket.on("message", data => {
          messages.push(JSON.parse(data.toString()));
        });

        await once(socket, "open");

        const [peer] = await incoming;

        matchRooms.join(room, peer);

        return {
          socket,
          messages
        };
      }

      const a = await connect(matchId);
      const b = await connect(matchId);
      const other = await connect("other");

      await settleNextOver(db);

      await Promise.all(
        [a, b, other].map(({ socket }) => {
          const closed = once(socket, "close");

          socket.close();

          return closed;
        })
      );

      const expected = {
        type: "leaderboard",
        matchId,
        cycleId: 1,
        leaderboard: [
          {
            rank: 1,
            userId: fan.id,
            name: "Fan",
            points: 10
          }
        ]
      };

      expect(a.messages).toEqual([expected]);

      expect(b.messages).toEqual([expected]);

      expect(other.messages).toEqual([]);
    } finally {
      for (const socket of hub.clients) {
        socket.terminate();
      }

      hub.close();
    }
  });
});