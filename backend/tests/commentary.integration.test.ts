import { once } from "node:events";
import { expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { getDatabase } from "../src/app.js";
import { claimJob } from "../src/jobs/job-queue.js";
import { geminiText } from "../src/modules/ai/gemini.js";

import {
  startCommentaryWorker
} from "../src/modules/ai/commentary-worker.js";

import {
  saveAndPublishCommentary
} from "../src/modules/ai/publish-commentary.js";

import {
  simulateDemoBall
} from "../src/modules/cricket/simulator.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));

type Event = {
  type: string;
  seq: number;
  commentary: string | null;
  source?: string;
};

it.runIf(process.env.RUN_COMMENTARY_TEST === "1")(
  "keeps balls live and attaches delayed commentary to the right delivery",
  async () => {
    const name = process.env.AUTH_TEST_DB;
    const url = new URL(process.env.DATABASE_URL ?? "");

    if (
      process.env.NODE_ENV !== "test" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      !name?.startsWith("krikbuzz_test_") ||
      url.pathname !== "/" + name
    ) {
      throw new Error("Expected an isolated local test database");
    }

    await import("../src/scripts/seed-demo.js");

    const { server, shutdown } = await import("../src/server.js");

    const db = getDatabase();
    const host = "127.0.0.1:" + process.env.PORT;

    const events: Event[] = [];

    let socket: WebSocket | undefined;
    let stop: (() => Promise<void>) | undefined;
    let release!: () => void;

    const gate = new Promise<void>(resolve => {
      release = resolve;
    });

    let expectedLine = "";

    vi.mocked(geminiText)
      .mockImplementationOnce(async input => {
        const { openings, endings } = JSON.parse(input);

        expectedLine = openings[1] + " " + endings[0];

        await gate;

        return JSON.stringify({
          line: expectedLine
        });
      })
      .mockImplementationOnce(async input => {
  const { openings, endings } = JSON.parse(input);

  return JSON.stringify({
    line: openings[0] + " " + endings[0]
  });
});

    try {
      if (!server.listening) {
  await vi.waitFor(
    () => {
      expect(server.listening).toBe(true);
    },
    {
      timeout: 5000,
      interval: 50
    }
  );
}

      socket = new WebSocket(
        `ws://${host}/ws?matchId=demo&since=0`
      );

      socket.on("message", data => {
        events.push(JSON.parse(data.toString()));
      });

      await once(socket, "open");

      await simulateDemoBall(db);

      const stale = await claimJob(db, "commentary");

      if (!stale) {
        throw new Error("Missing commentary job");
      }

      await db.backgroundJob.update({
        where: {
          jobKey: stale.jobKey
        },
        data: {
          leaseUntil: new Date(0)
        }
      });

      await expect(
        saveAndPublishCommentary(db, stale, {
          matchId: "demo",
          seq: 1,
          line: "Expired",
          source: "fallback"
        })
      ).rejects.toThrow("Job lease lost");

      stop = startCommentaryWorker(db, (job, result) =>
        saveAndPublishCommentary(db, job, result)
      );

      await vi.waitFor(
        () => expect(geminiText).toHaveBeenCalledTimes(1),
        { timeout: 5000 }
      );

      await simulateDemoBall(db);

      await vi.waitFor(
        () => expect(events).toHaveLength(3),
        { timeout: 5000 }
      );

      expect(events.map(e => [e.type, e.seq])).toEqual([
        ["ball", 1],
        ["ball", 2],
        ["commentary", 2]
      ]);

      expect(events[2]?.source).toBe("gemini");

      expect(events[2]?.commentary).toBeTruthy();

      release();

      await vi.waitFor(
        () => expect(events).toHaveLength(4),
        { timeout: 5000 }
      );

      expect(events[3]).toMatchObject({
        type: "commentary",
        seq: 1,
        source: "gemini",
        commentary: expectedLine
      });

      const response = await fetch(
        `http://${host}/api/matches/demo/balls?since=0`
      );

      expect(response.status).toBe(200);

      expect(await response.json()).toMatchObject({
        balls: [
          {
            seq: 1,
            commentary: expectedLine
          },
          {
            seq: 2,
            commentary: events[2]?.commentary
          }
        ]
      });

      expect(
        await db.backgroundJob.count({
          where: {
            type: "commentary",
            status: "succeeded"
          }
        })
      ).toBe(2);
    } finally {
      release();

      await stop?.();

      socket?.terminate();

      await shutdown();
    }
  },
  25000
);