import { expect, it } from "vitest";

import { getDatabase } from "../src/app.js";

import {
  readAskStats
} from "../src/modules/ask/ask.stats.js";

import type {
  AskIntent,
  AskClassification
} from "../src/modules/ask/ask.intent.js";

import {
  loadMatchState
} from "../src/modules/cricket/match-state.js";

import {
  persistDelivery
} from "../src/modules/cricket/persist-delivery.js";

import {
  restartDemo
} from "../src/modules/cricket/restart-demo.js";

it.runIf(process.env.RUN_ASK_TEST === "1")(
  "checks match facts, tied batters, a chase and a fresh cycle",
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

    const ask = (
      intent: AskIntent,
      scope: AskClassification["scope"] = "match"
    ) => readAskStats(db, "demo", { intent, scope });

    try {
      await db.match.update({
        where: { id: "demo" },
        data: { oversPerInnings: 1 }
      });

      let state = await loadMatchState(db, "demo");

      const ball = {
        extraType: "none",
        extras: 0,
        isLegal: true,
        wicket: false
      } as const;

      const away = state.lineups.away[6]!;
      const home = state.lineups.home[6]!;

      expect(await ask("top_scorer")).toBeNull();

      expect(
        await ask("score", "second")
      ).toBeNull();

      expect(await ask("unsupported")).toBeNull();

      for (const batRuns of [4, 1, 4, 1, 0, 0] as const) {
        state = (
          await persistDelivery(db, state, {
            ...ball,
            bowlerId: away,
            batRuns
          })
        ).next;
      }

      expect(await ask("top_scorer")).toMatchObject({
        names: ["Arjun Mehta", "Kabir Rao"],
        value: 5
      });

      expect(
        await ask("score", "first")
      ).toMatchObject({
        runs: 10,
        wickets: 0
      });

      expect(
        await ask("overs", "first")
      ).toMatchObject({
        overs: "1.0"
      });

      expect(
        await ask("run_rate", "first")
      ).toMatchObject({
        rate: 10
      });

      expect(await ask("target")).toMatchObject({
        target: 11
      });

      state = (
        await persistDelivery(db, state, {
          bowlerId: home,
          extraType: "wide",
          extras: 1,
          batRuns: 0,
          isLegal: false,
          wicket: false
        })
      ).next;

      expect(
        await ask("runs_needed")
      ).toMatchObject({
        runs: 10,
        balls: 6
      });

      expect(
        await ask("required_run_rate")
      ).toMatchObject({
        rate: 10
      });

      expect(
        await ask("run_rate", "current")
      ).toBeNull();

      expect(await ask("extras")).toMatchObject({
        value: 1
      });

      expect(
        await ask("current_batters")
      ).toMatchObject({
        striker: "Ethan Ward"
      });

      expect(await ask("match_result")).toBeNull();

      state = (
        await persistDelivery(db, state, {
          ...ball,
          bowlerId: home,
          batRuns: 0,
          wicket: true
        })
      ).next;

      expect(
        await ask("most_wickets")
      ).toMatchObject({
        names: ["Aman Iyer"],
        value: 1
      });

      expect(await ask("wickets")).toMatchObject({
        value: 1
      });

      for (const batRuns of [6, 4] as const) {
        state = (
          await persistDelivery(db, state, {
            ...ball,
            bowlerId: home,
            batRuns
          })
        ).next;
      }

      expect(
        await ask("fours", "first")
      ).toMatchObject({
        value: 2
      });

      expect(await ask("sixes")).toMatchObject({
        value: 1
      });

      expect(await ask("boundaries")).toMatchObject({
        value: 4
      });

      expect(await ask("last_ball")).toMatchObject({
        facts: { batRuns: 4 }
      });

      expect(await ask("match_result")).toMatchObject({
        result: {
          winner: "away",
          margin: 9
        }
      });

      expect(await ask("runs_needed")).toBeNull();

      await restartDemo(db, state);

      expect(await ask("last_ball")).toBeNull();
      expect(await ask("top_scorer")).toBeNull();
    } finally {
      await db.$disconnect();
    }
  },
  20000
);