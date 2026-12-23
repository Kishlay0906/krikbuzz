import { playDelivery } from "../src/modules/cricket/apply-ball.js";
import { loadMatchState } from "../src/modules/cricket/match-state.js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/db/prisma.js";
import type { CricketState } from "../src/modules/cricket/cricket.types.js";
import { persistDelivery } from "../src/modules/cricket/persist-delivery.js";

describe.runIf(Boolean(process.env.AUTH_TEST_DB))(
  "delivery persistence",
  () => {
    let db: ReturnType<typeof createPrismaClient>;

    beforeAll(() => {
      const url = process.env.DATABASE_URL;
      const name = process.env.AUTH_TEST_DB;

      if (
        !url ||
        !name?.startsWith("krikbuzz_test_") ||
        new URL(url).pathname !== "/" + name
      ) {
        throw new Error("Expected an isolated test database");
      }

      db = createPrismaClient(url);
    });

    afterAll(async () => {
      await db?.$disconnect();
    });

    async function fixture() {
      const matchId = randomUUID();
      const strikerId = randomUUID();
      const nonStrikerId = randomUUID();
      const bowlerId = randomUUID();

      await db.match.create({
        data: {
          id: matchId,
          homeTeam: "Home",
          awayTeam: "Away",
          oversPerInnings: 5
        }
      });

      await db.player.createMany({
        data: [
          {
            matchId,
            id: strikerId,
            name: "A",
            side: "home",
            battingOrder: 1
          },
          {
            matchId,
            id: nonStrikerId,
            name: "B",
            side: "home",
            battingOrder: 2
          },
          {
            matchId,
            id: bowlerId,
            name: "C",
            side: "away",
            battingOrder: 7
          }
        ]
      });

      await db.match.update({
        where: { id: matchId },
        data: { strikerId, nonStrikerId }
      });

      const state: CricketState = {
        matchId,
        cycleId: 1,
        lastSeq: 0,
        status: "scheduled",
        oversPerInnings: 5,
        innings: 1,
        target: null,
        battingSide: "home",
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        strikerId,
        nonStrikerId,
        lineups: {
          home: [strikerId, nonStrikerId],
          away: [bowlerId]
        }
      };

      const ball = {
        bowlerId,
        extraType: "none",
        isLegal: true,
        batRuns: 1,
        extras: 0,
        wicket: false
      } as const;

      return { matchId, state, ball };
    }

    it("rolls back the score if the over is missing", async () => {
      const { matchId, state, ball } = await fixture();

      const where = { id: matchId };

      const before = await db.match.findUniqueOrThrow({ where });

      await expect(
        persistDelivery(db, state, ball)
      ).rejects.toMatchObject({
        code: "P2003"
      });

      expect(
        await db.match.findUniqueOrThrow({ where })
      ).toEqual(before);

      expect(
        await db.delivery.count({ where: { matchId } })
      ).toBe(0);
    });

    it("commits only one of two competing writes", async () => {
      const { matchId, state, ball } = await fixture();

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const results = await Promise.allSettled([
        persistDelivery(db, state, ball),
        persistDelivery(db, state, ball)
      ]);

      expect(
        results.filter((r) => r.status === "fulfilled")
      ).toHaveLength(1);

      expect(
        results.find((r) => r.status === "rejected")?.reason
      ).toMatchObject({
        message: "Stale match state"
      });

      const match = await db.match.findUniqueOrThrow({
        where: { id: matchId }
      });

      const rows = await db.delivery.findMany({
        where: { matchId }
      });

      expect(match).toMatchObject({
        runs: 1,
        legalBalls: 1,
        lastSeq: 1,
        strikerId: state.nonStrikerId
      });

      expect(rows).toHaveLength(1);

      expect(rows[0]).toMatchObject({
        seq: 1,
        over: 1,
        batterId: state.strikerId,
        scoreAfter: {
          runs: 1,
          legalBalls: 1,
          lastSeq: 1
        }
      });
    });
        it("restores the same score and open over after replay", async () => {
      const { matchId, ball } = await fixture();

      await db.player.createMany({
        data: (["home", "away"] as const).flatMap((side) =>
          Array.from({ length: 11 }, (_, i) => ({
            matchId,
            side,
            name: side + i,
            battingOrder: i + 1
          }))
        ),
        skipDuplicates: true
      });

      const key = {
        matchId,
        cycleId: 1,
        innings: 1
      };

      await db.over.create({
        data: {
          ...key,
          number: 1
        }
      });

      const initial = await loadMatchState(db, matchId);

      const wide = {
        ...ball,
        extraType: "wide",
        isLegal: false,
        batRuns: 0,
        extras: 1
      } as const;

      const overs = () =>
        db.over.findMany({
          where: key,
          orderBy: { number: "asc" },
          select: {
            number: true,
            status: true,
            legalBalls: true,
            totalRuns: true
          }
        });

      let state = (await persistDelivery(db, initial, wide)).next;

      expect(await overs()).toEqual([
        {
          number: 1,
          status: "started",
          legalBalls: 0,
          totalRuns: 1
        },
        {
          number: 2,
          status: "open",
          legalBalls: 0,
          totalRuns: 0
        }
      ]);

      for (let i = 0; i < 6; i++) {
        state = (await persistDelivery(db, state, ball)).next;
      }

      const rows = await db.delivery.findMany({
        where: key,
        orderBy: { seq: "asc" }
      });

      expect(rows).toHaveLength(7);

      let replay = initial;

      for (const row of rows) {
        const outcome = row.extraType === "wide" ? wide : ball;

        expect(row).toMatchObject({
          ...outcome,
          seq: replay.lastSeq + 1
        });

        replay = playDelivery(replay, outcome).next;
      }

      expect(replay).toMatchObject({
        runs: 7,
        legalBalls: 6,
        lastSeq: 7
      });

      expect(await loadMatchState(db, matchId)).toEqual(replay);

      expect(await overs()).toEqual([
        {
          number: 1,
          status: "closed",
          legalBalls: 6,
          totalRuns: 7
        },
        {
          number: 2,
          status: "open",
          legalBalls: 0,
          totalRuns: 0
        }
      ]);
    });
  }
);