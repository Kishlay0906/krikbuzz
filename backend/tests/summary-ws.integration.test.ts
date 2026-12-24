import { restartDemo } from "../src/modules/cricket/restart-demo.js";
import { once } from "node:events";
import { WebSocket } from "ws";
import { expect, it, vi } from "vitest";
import { getDatabase } from "../src/app.js";
import { geminiText } from "../src/modules/ai/gemini.js";
import { startSummaryWorker } from "../src/modules/ai/innings-summary-worker.js";
import { loadMatchState } from "../src/modules/cricket/match-state.js";
import { persistDelivery } from "../src/modules/cricket/persist-delivery.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));

it.runIf(process.env.RUN_SUMMARY_WS === "1")(
  "keeps balls live and sends saved summaries only to the correct room",
  async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    const name = process.env.AUTH_TEST_DB;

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
    const sockets: WebSocket[] = [];

    let stop: (() => Promise<void>) | undefined;
    let release!: () => void;

    const gate = new Promise<void>(resolve => {
      release = resolve;
    });

    async function watch(id: string) {
      const host = "127.0.0.1:" + process.env.PORT;

      const ws = new WebSocket(
        `ws://${host}/ws?matchId=${id}&since=0`
      );

      sockets.push(ws);

      const balls: number[] = [];
      const summaries: unknown[] = [];

      ws.on("message", data => {
        const event = JSON.parse(data.toString());

        if (event.type === "ball") {
          balls.push(event.seq);
        }

        if (event.type === "inningsSummary") {
          summaries.push(event);
        }
      });

      await once(ws, "open");

      return { balls, summaries };
    }

    const first = {
      score: "The innings ended at 4/0 after 1 over.",
      batting: "Arjun Mehta top-scored with 4 runs.",
      over: "Over 1 was the most productive with 4 runs."
    };

    vi.mocked(geminiText)
      .mockImplementationOnce(async () => {
        await gate;
        return JSON.stringify(first);
      })
      .mockRejectedValueOnce(new Error("Timeout"));

    try {
      if (!server.listening) {
        await once(server, "listening");
      }

      await db.match.update({
        where: { id: "demo" },
        data: { oversPerInnings: 1 }
      });

      await db.match.create({
        data: {
          id: "other",
          homeTeam: "A",
          awayTeam: "B",
          oversPerInnings: 1
        }
      });

      const a = await watch("demo");
      const b = await watch("demo");
      const other = await watch("other");

      let state = await loadMatchState(db, "demo");

      const ball = {
        extraType: "none",
        extras: 0,
        isLegal: true,
        wicket: false
      } as const;

      const bowlerId = state.lineups.away[6]!;

      for (const batRuns of [4, 0, 0, 0, 0, 0] as const) {
        state = (
          await persistDelivery(db, state, {
            ...ball,
            bowlerId,
            batRuns
          })
        ).next;
      }

      stop = startSummaryWorker(db);

      await vi.waitFor(
        () => expect(geminiText).toHaveBeenCalledTimes(1),
        { timeout: 5000 }
      );

      await persistDelivery(db, state, {
        ...ball,
        bowlerId: state.lineups.home[6]!,
        batRuns: 6
      });

      await vi.waitFor(() => {
        for (const fan of [a, b]) {
          expect(fan.balls).toEqual([1, 2, 3, 4, 5, 6, 7]);
          expect(fan.summaries).toHaveLength(0);
        }
      }, { timeout: 5000 });
      const api = `http://127.0.0.1:${process.env.PORT}/api/matches`;

      const endpoint = api + "/demo/summaries";

      const empty = await fetch(endpoint);

      expect(empty.status).toBe(200);

      expect(await empty.json()).toEqual({
        matchId: "demo",
        cycleId: 1,
        summaries: []
      });
      release();

      await vi.waitFor(() => {
        expect(a.summaries).toHaveLength(2);
        expect(b.summaries).toHaveLength(2);
      }, { timeout: 8000 });

      await Promise.all(
        sockets.map(async ws => {
          const pong = once(ws, "pong", {
            signal: AbortSignal.timeout(3000)
          });

          ws.ping();
          await pong;
        })
      );

      const saved = await db.backgroundJob.findMany({
        where: {
          type: "inningsSummary",
          status: "succeeded"
        },
        orderBy: { jobKey: "asc" },
        select: { result: true }
      });

      const events = saved.map(row => row.result);

      const base = {
        type: "inningsSummary",
        matchId: "demo",
        cycleId: 1
      };

      expect(events).toMatchObject([
        {
          ...base,
          innings: 1,
          source: "gemini",
          highlights: Object.values(first)
        },
        {
          ...base,
          innings: 2,
          source: "fallback",
          highlights: [
            "The innings ended at 6/0 after 0.1 overs.",
            "Ethan Ward top-scored with 6 runs.",
            "Over 1 was the most productive with 6 runs."
          ]
        }
      ]);

      expect(a.summaries).toEqual(events);
      expect(b.summaries).toEqual(events);

      expect(other).toEqual({
        balls: [],
        summaries: []
      });
            const current = await fetch(endpoint);

      expect(current.status).toBe(200);

      expect(
        current.headers.get("cache-control")
      ).toBe("no-store");

      const history = {
        matchId: "demo",
        cycleId: 1,
        summaries: events
      };

      expect(await current.json()).toEqual(history);

      expect(
        (await fetch(endpoint + "?cycleId=0")).status
      ).toBe(400);

      expect(
        (await fetch(endpoint + "?cycleId=2")).status
      ).toBe(404);

      expect(
        (await fetch(api + "/missing/summaries")).status
      ).toBe(404);

      const separate = await fetch(api + "/other/summaries");

      expect(await separate.json()).toEqual({
        matchId: "other",
        cycleId: 1,
        summaries: []
      });

      await restartDemo(
        db,
        await loadMatchState(db, "demo")
      );

      const fresh = await fetch(endpoint);

      expect(await fresh.json()).toEqual({
        matchId: "demo",
        cycleId: 2,
        summaries: []
      });

      const previous = await fetch(endpoint + "?cycleId=1");

      expect(await previous.json()).toEqual(history);

      expect(geminiText).toHaveBeenCalledTimes(2);
    } finally {
      release();

      await stop?.();

      for (const ws of sockets) {
        ws.terminate();
      }

      await shutdown();
    }
  },
  30000
);