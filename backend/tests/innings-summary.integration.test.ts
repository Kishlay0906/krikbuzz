import { expect, it, vi } from "vitest";
import { matchRooms } from "../src/realtime/match-rooms.js";
import { processNextSummary } from "../src/modules/ai/innings-summary-worker.js";
import { getDatabase } from "../src/app.js";
import { enqueueJob } from "../src/jobs/job-queue.js";
import { loadMatchState } from "../src/modules/cricket/match-state.js";
import { persistDelivery } from "../src/modules/cricket/persist-delivery.js";
import { restartDemo } from "../src/modules/cricket/restart-demo.js";
vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn().mockRejectedValue(
    new Error("Simulated quota limit")
  )
}));

it.runIf(process.env.RUN_SUMMARY_TEST === "1")(
  "queues one summary per finished innings, including a chase won on a wide",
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

    const db = getDatabase();

    const jobs = () =>
      db.backgroundJob.findMany({
        where: {
          type: "inningsSummary"
        },
        orderBy: {
          jobKey: "asc"
        },
        select: {
          jobKey: true,
          payload: true,
          status: true
        }
      });

    const expected = (cycleId: number, innings: number) => ({
      jobKey: `summary:demo:${cycleId}:${innings}`,
      payload: {
        matchId: "demo",
        cycleId,
        innings
      },
      status: "pending"
    });

    try {
      await db.match.update({
        where: { id: "demo" },
        data: { oversPerInnings: 2 }
      });

      let state = await loadMatchState(db, "demo");

      const dot = {
        extraType: "none",
        extras: 0,
        isLegal: true,
        wicket: false,
        batRuns: 0
      } as const;

      async function playOver(index: number) {
        const bowlerId = state.lineups.away[index]!;

        for (let i = 0; i < 6; i++) {
          state = (
            await persistDelivery(db, state, {
              ...dot,
              bowlerId
            })
          ).next;
        }
      }

      await playOver(6);

      expect(await jobs()).toEqual([]);

      await playOver(7);

      const first = expected(1, 1);

      expect(await jobs()).toEqual([first]);

      const inserted = await db.$transaction(tx =>
        enqueueJob(
          tx,
          "inningsSummary",
          first.jobKey,
          first.payload
        )
      );

      expect(inserted).toBe(false);

      state = (
        await persistDelivery(db, state, {
          bowlerId: state.lineups.home[6]!,
          extraType: "wide",
          extras: 1,
          isLegal: false,
          wicket: false,
          batRuns: 0
        })
      ).next;

      expect(state.status).toBe("completed");

      expect(await jobs()).toEqual([
        first,
        expected(1, 2)
      ]);

      state = await restartDemo(db, state);

      await playOver(6);
      await playOver(7);

      expect(await jobs()).toEqual([
        first,
        expected(1, 2),
        expected(2, 1)
      ]);
          const publish = vi.spyOn(matchRooms, "publish");

      try {
        await Promise.all([
          processNextSummary(db),
          processNextSummary(db)
        ]);

        await processNextSummary(db);

        await processNextSummary(db);

        expect(publish).toHaveBeenCalledTimes(3);

        for (const { jobKey, payload } of [
          first,
          expected(1, 2),
          expected(2, 1)
        ]) {
          const saved = await db.backgroundJob.findUniqueOrThrow({
            where: { jobKey }
          });

          expect(saved.status).toBe("succeeded");

          expect(saved.attempts).toBe(1);

          expect(saved.result).toMatchObject({
            type: "inningsSummary",
            ...payload,
            source: "fallback",
            highlights: [
              expect.any(String),
              expect.any(String),
              expect.any(String)
            ]
          });

          expect(publish).toHaveBeenCalledWith(saved.result);
        }
      } finally {
        publish.mockRestore();
      }} 
    finally {
      await db.$disconnect();
    }
  },
  30000
);