
import { readCommentaryFacts } from "../src/modules/ai/commentary-facts.js";
import { settleNextOver } from "../src/modules/predictions/settlement.js";
import { submitPrediction } from "../src/modules/predictions/prediction.service.js";
import { getPredictionWindow } from "../src/modules/predictions/prediction-window.js";
import { once } from "node:events";
import { WebSocket, WebSocketServer } from "ws";
import { matchRooms } from "../src/realtime/match-rooms.js";
import { simulateDemoBall } from "../src/modules/cricket/simulator.js";
import { playDelivery } from "../src/modules/cricket/apply-ball.js";
import { loadMatchState } from "../src/modules/cricket/match-state.js";
import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from "vitest";
import request from "supertest";
import { app, getDatabase } from "../src/app.js";
import type { CricketState } from "../src/modules/cricket/cricket.types.js";
import { persistDelivery } from "../src/modules/cricket/persist-delivery.js";

describe.runIf(Boolean(process.env.AUTH_TEST_DB))(
  "delivery persistence",
  () => {
    let db: ReturnType<typeof getDatabase>;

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

      db = getDatabase();
    });

    afterAll(async () => {
      await db?.$disconnect();
    });
    it("moves the prediction window on the first delivery, even a wide", async () => {
      const { matchId, state, ball } = await fixture();

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      async function readWindow() {
        const match = await db.match.findUniqueOrThrow({
          where: { id: matchId }
        });

        return getPredictionWindow(db, match);
      }

      const key = {
        cycleId: 1,
        innings: 1
      };

      expect(await readWindow()).toEqual({
        ...key,
        over: 1
      });

      const wide = await persistDelivery(db, state, {
        ...ball,
        extraType: "wide",
        isLegal: false,
        batRuns: 0,
        extras: 1
      });

      expect(wide.next.legalBalls).toBe(0);

      expect(await readWindow()).toEqual({
        ...key,
        over: 2
      });

      let next = wide.next;

      for (let i = 0; i < 6; i++) {
        next = (await persistDelivery(db, next, ball)).next;
      }

      expect(await readWindow()).toEqual({
        ...key,
        over: 2
      });

      await persistDelivery(db, next, ball);

      expect(await readWindow()).toEqual({
        ...key,
        over: 3
      });
    });
        it("accepts an early pick and rejects a second fan after a wide", async () => {
      const { matchId, state, ball } = await fixture();

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const createFan = () =>
        db.user.create({
          data: {
            email: `${randomUUID()}@example.com`,
            name: "Test fan",
            passwordHash: "unused-in-this-test"
          }
        });

      const early = await createFan();
      const late = await createFan();

      const pick = {
        innings: 1,
        over: 1,
        bucket: "6-10"
      } as const;

      await submitPrediction(db, matchId, early.id, pick);

      await persistDelivery(db, state, {
        ...ball,
        extraType: "wide",
        isLegal: false,
        batRuns: 0,
        extras: 1
      });

      await expect(
        submitPrediction(db, matchId, late.id, pick)
      ).rejects.toMatchObject({
        statusCode: 409,
        code: "PREDICTION_LOCKED"
      });

      const saved = await db.prediction.findMany({
        where: { matchId },
        select: {
          userId: true,
          over: true,
          bucket: true
        }
      });

      expect(saved).toEqual([
        {
          userId: early.id,
          over: 1,
          bucket: "medium"
        }
      ]);
    });

        it("saves only one of two simultaneous picks by the same fan", async () => {
      const { matchId } = await fixture();

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const { body } = await request(app)
        .post("/api/auth/signup")
        .send({
          name: "Prediction Test",
          email: `pick-${randomUUID()}@example.test`,
          password: randomUUID()
        })
        .expect(201);

      const path = `/api/matches/${matchId}/predictions`;

      const post = (bucket: string) =>
        request(app)
          .post(path)
          .set("Authorization", `Bearer ${body.token}`)
          .send({
            innings: 1,
            over: 1,
            bucket
          });

      await request(app).post(path).expect(401);

      await post("5-10").expect(400);

      const responses = await Promise.all([
        post("0-5"),
        post("11+")
      ]);

      expect(
        responses.map(r => r.status).sort()
      ).toEqual([201, 409]);

      const winner = responses.find(r => r.status === 201);

      const loser = responses.find(r => r.status === 409);

      expect(loser?.body.error.code).toBe(
        "DUPLICATE_PREDICTION"
      );

      const bucket = winner?.body.prediction.bucket;

      expect(["0-5", "11+"]).toContain(bucket);

      const rows = await db.prediction.findMany({
        where: { matchId },
        select: {
          userId: true,
          bucket: true
        }
      });

      expect(rows).toEqual([
        {
          userId: body.user.id,
          bucket: bucket === "0-5" ? "low" : "high"
        }
      ]);
    }, 15000);
        it("ranks settled predictions across innings in the current cycle", async () => {
      const { matchId } = await fixture();

      const path = `/api/matches/${matchId}/leaderboard`;

      await request(app)
        .get("/api/matches/missing/leaderboard")
        .expect(404);

      await request(app).get(path).expect(200, {
        matchId,
        cycleId: 1,
        leaderboard: []
      });

      const a = randomUUID();
      const b = randomUUID();
      const c = randomUUID();
      const d = randomUUID();

      await db.user.createMany({
        data: [a, b, c, d].map((id, i) => ({
          id,
          name: `Fan ${i + 1}`,
          email: `${id}@example.test`,
          passwordHash: "unused-in-this-test"
        }))
      });

      await db.match.update({
        where: { id: matchId },
        data: { cycleId: 2 }
      });

      const closed = {
        matchId,
        number: 1,
        status: "closed",
        legalBalls: 6
      } as const;

      await db.over.createMany({
        data: [
          { ...closed, cycleId: 1, innings: 1 },
          { ...closed, cycleId: 2, innings: 1 },
          { ...closed, cycleId: 2, innings: 2 },
          {
            matchId,
            cycleId: 2,
            innings: 2,
            number: 2
          }
        ]
      });

      const pick = {
        matchId,
        cycleId: 2,
        innings: 1,
        over: 1,
        bucket: "low"
      } as const;

      await db.prediction.createMany({
        data: [
          {
            ...pick,
            userId: c,
            cycleId: 1,
            points: 10
          },
          {
            ...pick,
            userId: a,
            points: 10
          },
          {
            ...pick,
            userId: a,
            innings: 2,
            bucket: "medium",
            points: 3
          },
          {
            ...pick,
            userId: b,
            bucket: "medium",
            points: 3
          },
          {
            ...pick,
            userId: b,
            innings: 2,
            points: 10
          },
          {
            ...pick,
            userId: c,
            bucket: "high",
            points: 0
          },
          {
            ...pick,
            userId: d,
            innings: 2,
            over: 2,
            points: null
          }
        ]
      });

      const res = await request(app)
        .get(path)
        .expect(200);

      expect(res.body).toEqual({
        matchId,
        cycleId: 2,
        leaderboard: [
          {
            rank: 1,
            userId: a,
            name: "Fan 1",
            points: 13
          },
          {
            rank: 1,
            userId: b,
            name: "Fan 2",
            points: 13
          },
          {
            rank: 3,
            userId: c,
            name: "Fan 3",
            points: 0
          }
        ]
      });
    });
        async function predictionFan() {
      return db.user.create({
        data: {
          name: "Test fan",
          email: `${randomUUID()}@example.test`,
          passwordHash: "unused-in-test"
        }
      });
    }

    it("blocks a prediction racing the opening wide", async () => {
      const { matchId, state, ball } = await fixture();
      const fan = await predictionFan();

      await db.over.create({
        data: { matchId, cycleId: 1, innings: 1, number: 1 }
      });

      let delivery: Promise<unknown> | undefined;
      let pick: Promise<unknown> | undefined;

      await db.$transaction(async tx => {
        const [lock] = await tx.$queryRaw<{ pid: number }[]>`
          SELECT pg_backend_pid() AS pid FROM overs
          WHERE match_id = ${matchId} FOR UPDATE
        `;

        if (!lock) throw new Error("Missing test over");

        async function waitingOn(pid: number) {
          return vi.waitFor(async () => {
            await tx.$executeRaw`SELECT pg_stat_clear_snapshot()`;

            const [row] = await tx.$queryRaw<{ pid: number }[]>`
              SELECT pid FROM pg_stat_activity
              WHERE datname = current_database()
                AND ${pid}::int = ANY(pg_blocking_pids(pid))
            `;

            if (!row) {
              throw new Error("Expected a blocked transaction");
            }

            return row.pid;
          }, { timeout: 2000, interval: 25 });
        }

        delivery = persistDelivery(db, state, {
          ...ball,
          extraType: "wide",
          batRuns: 0,
          extras: 1,
          isLegal: false
        });

        const writer = await waitingOn(lock.pid);

        pick = submitPrediction(db, matchId, fan.id, {
          innings: 1,
          over: 1,
          bucket: "6-10"
        }).catch(error => error);

        await waitingOn(writer);
      });

      await delivery;

      expect(await pick).toMatchObject({
        statusCode: 409,
        code: "PREDICTION_LOCKED"
      });

      expect(
        await db.prediction.count({ where: { matchId } })
      ).toBe(0);
    }, 15000);

    it.each([
      { total: 5, runs: [4, 0], points: [10, 3, 0] },
      { total: 6, runs: [4, 1], points: [3, 10, 3] },
      { total: 10, runs: [6, 3], points: [3, 10, 3] },
      { total: 11, runs: [6, 4], points: [0, 3, 10] }
    ] as const)(
      "settles $total runs including a wide exactly once",
      async row => {
        const { matchId, state, ball } = await fixture();

        await db.over.create({
          data: { matchId, cycleId: 1, innings: 1, number: 1 }
        });

        const ids: string[] = [];

        for (const bucket of ["0-5", "6-10", "11+"] as const) {
          const fan = await predictionFan();

          ids.push(fan.id);

          await submitPrediction(db, matchId, fan.id, {
            innings: 1,
            over: 1,
            bucket
          });
        }

        const where = {
          jobKey: `score:${matchId}:1:1:1`
        };

        let next = (await persistDelivery(db, state, {
          ...ball,
          extraType: "wide",
          batRuns: 0,
          extras: 1,
          isLegal: false
        })).next;

        for (const batRuns of [...row.runs, 0, 0, 0] as const) {
          next = (
            await persistDelivery(db, next, { ...ball, batRuns })
          ).next;
        }

        expect(
          await db.backgroundJob.count({ where })
        ).toBe(0);

        await persistDelivery(db, next, {
          ...ball,
          batRuns: 0
        });

        const queued = await db.backgroundJob.findUniqueOrThrow({
          where
        });

        expect(queued).toMatchObject({
          status: "pending",
          attempts: 0
        });

        for (const attempts of [1, 2]) {
          await db.backgroundJob.update({
            where,
            data: {
              status: "pending",
              availableAt: new Date(0)
            }
          });

          await settleNextOver(db);

          const job = await db.backgroundJob.findUniqueOrThrow({
            where
          });

          expect(job).toMatchObject({
            status: "succeeded",
            attempts
          });

          const picks = await db.prediction.findMany({
            where: { matchId }
          });

          expect(
            ids.map(id => picks.find(p => p.userId === id)?.points)
          ).toEqual(row.points);
        }
      }
    );

    it("leaves a partial final over unscored", async () => {
      const { matchId, state, ball } = await fixture();
      const fan = await predictionFan();

      const chase = {
        innings: 2,
        status: "live",
        target: 1
      } as const;

      await db.match.update({
        where: { id: matchId },
        data: chase
      });

      await db.over.create({
        data: { matchId, cycleId: 1, innings: 2, number: 1 }
      });

      await submitPrediction(db, matchId, fan.id, {
        innings: 2,
        over: 1,
        bucket: "0-5"
      });

      await persistDelivery(db, {
        ...state,
        ...chase
      }, ball);

      const pick = await db.prediction.findFirstOrThrow({
        where: { matchId },
        include: { overRecord: true }
      });

      expect(pick.points).toBeNull();
      expect(pick.overRecord.status).toBe("voided");

      expect(
        await db.backgroundJob.count({
          where: {
            jobKey: `score:${matchId}:1:2:1`
          }
        })
      ).toBe(0);
    });

        it("queues one commentary job per saved delivery, including wides", async () => {
      const { matchId, state, ball } = await fixture();

      const over = {
        matchId,
        cycleId: 1,
        innings: 1,
        number: 1
      };

      const jobs = () =>
        db.backgroundJob.findMany({
          where: {
            type: "commentary",
            jobKey: {
              startsWith: `commentary:${matchId}:`
            }
          },
          select: {
            jobKey: true,
            payload: true,
            status: true
          },
          orderBy: {
            jobKey: "asc"
          }
        });

      await db.over.create({
        data: {
          ...over,
          status: "voided"
        }
      });

      await expect(
        persistDelivery(db, state, ball)
      ).rejects.toThrow("Stale over state");

      expect(await jobs()).toEqual([]);

      await db.over.updateMany({
        where: over,
        data: {
          status: "open"
        }
      });

      const wide = await persistDelivery(db, state, {
        ...ball,
        extraType: "wide",
        isLegal: false,
        batRuns: 0,
        extras: 1
      });

      await persistDelivery(db, wide.next, ball);

      await expect(
        persistDelivery(db, wide.next, ball)
      ).rejects.toThrow("Stale match state");

      expect(await jobs()).toEqual(
        [1, 2].map(seq => ({
          jobKey: `commentary:${matchId}:${seq}`,
          payload: {
            matchId,
            seq
          },
          status: "pending"
        }))
      );
    });

        it("loads only the queued delivery even after another ball is saved", async () => {
      const { matchId, state, ball } = await fixture();

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const first = await persistDelivery(db, state, {
        ...ball,
        extraType: "noBall",
        isLegal: false,
        batRuns: 4,
        extras: 1
      });

      await persistDelivery(db, first.next, ball);

      const job = await db.backgroundJob.findUniqueOrThrow({
        where: {
          jobKey: `commentary:${matchId}:1`
        }
      });

      expect(
        await readCommentaryFacts(db, job.payload)
      ).toEqual({
        key: {
          matchId,
          seq: 1
        },
        facts: {
          innings: 1,
          over: 1,
          batter: "A",
          bowler: "C",
          batRuns: 4,
          extras: 1,
          extraType: "noBall",
          totalRuns: 5,
          isLegal: false,
          wicket: false
        }
      });
    });

    it("rejects invalid jobs and missing deliveries", async () => {
      const matchId = randomUUID();

      await expect(
        readCommentaryFacts(db, {
          matchId,
          seq: 0
        })
      ).rejects.toMatchObject({
        name: "ZodError"
      });

      await expect(
        readCommentaryFacts(db, {
          matchId,
          seq: 1
        })
      ).rejects.toMatchObject({
        code: "P2025"
      });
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

        it("publishes one ball after commit and none on rollback", async () => {
      const { matchId, state, ball } = await fixture();

      const over = {
        matchId,
        cycleId: 1,
        innings: 1,
        number: 1
      };

      const publish = vi.spyOn(matchRooms, "publish");

      try {
        await db.over.create({
          data: {
            ...over,
            status: "voided"
          }
        });

        await expect(
          persistDelivery(db, state, ball)
        ).rejects.toThrow("Stale over state");

        expect(publish).not.toHaveBeenCalled();

        expect(
          await db.delivery.count({
            where: { matchId }
          })
        ).toBe(0);

        await db.over.updateMany({
          where: over,
          data: {
            status: "open"
          }
        });

        const { delivery } = await persistDelivery(
          db,
          state,
          ball
        );

        expect(delivery.seq).toBe(1);

        expect(publish).toHaveBeenCalledTimes(1);

        expect(publish).toHaveBeenCalledWith({
          type: "ball",
          ...delivery
        });

        const replay = await request(app)
          .get(`/api/matches/${matchId}/balls?since=0`)
          .expect(200);

        const event = publish.mock.calls[0]?.[0];

        expect(replay.body.balls).toEqual([
          JSON.parse(JSON.stringify(event))
        ]);
      } finally {
        publish.mockRestore();
      }
    });
    it("recovers a skipped broadcast and a missing final ball", async () => {
      const { matchId, state, ball } = await fixture();

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const hub = new WebSocketServer({
        host: "127.0.0.1",
        port: 0
      });

      await once(hub, "listening");

      const publish = vi.spyOn(matchRooms, "publish");

      try {
        const address = hub.address();

        if (!address || typeof address === "string") {
          throw new Error("Missing port");
        }

        const incoming = once(hub, "connection");

        const fan = new WebSocket(
          `ws://127.0.0.1:${address.port}`
        );

        const received: number[] = [];

        fan.on("message", data => {
          received.push(
            JSON.parse(data.toString()).seq
          );
        });

        await once(fan, "open");

        const [peer] = await incoming;

        await matchRooms.joinWithReplay(
          db,
          matchId,
          peer,
          0
        );

        publish.mockImplementationOnce(() => undefined);

        const first = await persistDelivery(
          db,
          state,
          ball
        );

        const second = await persistDelivery(
          db,
          first.next,
          ball
        );

        await matchRooms.recoverMissed(db);

        publish.mockImplementationOnce(() => undefined);

        await persistDelivery(
          db,
          second.next,
          ball
        );

        await matchRooms.recoverMissed(db);

        await matchRooms.recoverMissed(db);

        const closed = once(fan, "close");

        peer.close();

        await closed;

        expect(received).toEqual([1, 2, 3]);
      } finally {
        publish.mockRestore();

        for (const client of hub.clients) {
          client.terminate();
        }

        hub.close();
      }
    });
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
        it("starts a new demo cycle without losing delivery history", async () => {
                  
      const players = (["home", "away"] as const).flatMap((side) =>
        Array.from({ length: 11 }, (_, i) => ({
          id: randomUUID(),
          name: side + (i + 1),
          side,
          battingOrder: i + 1
        }))
      );

      await db.match.create({
        data: {
          id: "demo",
          homeTeam: "Home",
          awayTeam: "Away",
          oversPerInnings: 1,
          players: {
            create: players
          },
          overs: {
            create: {
              cycleId: 1,
              innings: 1,
              number: 1
            }
          }
        }
      });

      await db.match.update({
        where: { id: "demo" },
        data: {
          strikerId: players[0]!.id,
          nonStrikerId: players[1]!.id
        }
      });

      let state = await loadMatchState(db, "demo");

      for (
        let i = 0;
        i < 30 && state.status !== "completed";
        i++
      ) {
        expect(await simulateDemoBall(db)).toBe(true);

        state = await loadMatchState(db, "demo");
      }

      expect(state.status).toBe("completed");

      const last = state.lastSeq;

            const path = "/api/matches/demo/scorecard";
      const finished = await request(app).get(path).expect(200);

      expect(finished.body.scorecard.innings).toHaveLength(2);
      expect(finished.body.scorecard.result).not.toBeNull();

      expect(await simulateDemoBall(db)).toBe(true);

      const next = await loadMatchState(db, "demo");

      expect(next).toMatchObject({
        cycleId: 2,
        lastSeq: last + 1,
        status: "live",
        innings: 1,
        battingSide: "home",
        target: null
      });
      const restarted = await request(app).get(path).expect(200);

      expect(restarted.body.scorecard).toMatchObject({
        cycleId: 2,
        lastSeq: last + 1,
        result: null,
        innings: [
          {
            number: 1,
            runs: next.runs,
            wickets: next.wickets
          }
        ]
      });
      const first = await db.delivery.findUniqueOrThrow({
        where: {
          matchId_seq: {
            matchId: "demo",
            seq: last + 1
          }
        }
      });

      expect(first).toMatchObject({
        cycleId: 2,
        over: 1,
        batterId: players[0]!.id
      });

      expect(next.runs).toBe(first.batRuns + first.extras);

      expect(next.wickets).toBe(Number(first.wicket));

      expect(next.legalBalls).toBe(Number(first.isLegal));

      expect(
        await db.delivery.count({
          where: {
            matchId: "demo",
            cycleId: 1
          }
        })
      ).toBe(last);
            const replay = await request(app)
        .get(`/api/matches/demo/balls?since=${last - 1}`)
        .expect(200);

      expect(replay.body.balls).toMatchObject([
        {
          cycleId: 1,
          seq: last
        },
        {
          cycleId: 2,
          seq: last + 1
        }
      ]);
    }, 15000);

        it("replays only missed balls, including illegal deliveries", async () => {
      const { matchId, state, ball } = await fixture();

      const path = `/api/matches/${matchId}/balls`;

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const first = await persistDelivery(db, state, ball);

      const wide = await persistDelivery(db, first.next, {
        ...ball,
        extraType: "wide",
        isLegal: false,
        batRuns: 0,
        extras: 1
      });

      await persistDelivery(db, wide.next, {
        ...ball,
        extraType: "noBall",
        isLegal: false,
        extras: 1
      });

      const res = await request(app)
        .get(path + "?since=1")
        .expect(200);

      expect(res.body.balls).toMatchObject([
        {
          type: "ball",
          matchId,
          seq: 2,
          extraType: "wide"
        },
        {
          type: "ball",
          matchId,
          seq: 3,
          extraType: "noBall"
        }
      ]);

      await request(app)
        .get(path + "?since=3")
        .expect(200, { balls: [] });

      const all = await request(app)
        .get(path)
        .expect(200);

      expect(all.body.balls).toHaveLength(3);
    });
    it("reconciles batting, bowling and all four extras", async () => {
      const { matchId, state, ball } = await fixture();

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const path = `/api/matches/${matchId}/scorecard`;
      const empty = await request(app).get(path).expect(200);

      expect(empty.body.scorecard.innings[0].runRate).toBeNull();

      const extra = {
        ...ball,
        batRuns: 0,
        extras: 1
      } as const;

      const deliveries = [
        { ...extra, extraType: "wide", isLegal: false },
        { ...extra, extraType: "noBall", isLegal: false, batRuns: 4 },
        { ...extra, extraType: "bye" },
        { ...extra, extraType: "legBye" },
        { ...ball, batRuns: 6 }
      ] as const;

      let current: CricketState = state;

      for (const delivery of deliveries) {
        current = (await persistDelivery(db, current, delivery)).next;
      }

      const res = await request(app).get(path).expect(200);

      expect(res.body.scorecard.innings[0]).toMatchObject({
        runs: 14,
        wickets: 0,
        legalBalls: 3,
        overs: "0.3",
        extras: {
          wide: 1,
          noBall: 1,
          bye: 1,
          legBye: 1,
          total: 4
        },
        batting: [
          {
            name: "A",
            runs: 10,
            balls: 3,
            fours: 1,
            sixes: 1,
            strikeRate: 333.33
          },
          {
            name: "B",
            runs: 0,
            balls: 1
          }
        ],
        bowling: [
          {
            name: "C",
            runs: 12,
            legalBalls: 3,
            economy: 24
          }
        ]
      });

      await request(app)
        .get("/api/matches/missing/scorecard")
        .expect(404);
    });
        it("allows only an admin to simulate one delivery", async () => {
      const { matchId } = await fixture();

      await db.player.createMany({
        data: (["home", "away"] as const).flatMap(side =>
          Array.from({ length: 11 }, (_, i) => ({
            matchId,
            side,
            name: side + i,
            battingOrder: i + 1
          }))
        ),
        skipDuplicates: true
      });

      await db.over.create({
        data: {
          matchId,
          cycleId: 1,
          innings: 1,
          number: 1
        }
      });

      const path = `/api/matches/${matchId}/simulate`;

      const count = () =>
        db.delivery.count({
          where: { matchId }
        });

      await request(app)
        .post(path)
        .expect(401);

      await request(app)
        .post(path)
        .set("Authorization", "Bearer invalid")
        .expect(401);

      const { body } = await request(app)
        .post("/api/auth/signup")
        .send({
          name: "Simulator Test",
          email: `sim-${randomUUID()}@example.test`,
          password: randomUUID()
        })
        .expect(201);

      const post = (url = path) =>
        request(app)
          .post(url)
          .set("Authorization", `Bearer ${body.token}`);

      await post()
        .send({ role: "admin" })
        .expect(403);

      expect(await count()).toBe(0);

      const where = { id: body.user.id };

      await db.user.update({
        where,
        data: { role: "admin" }
      });

      await post("/api/matches/missing/simulate")
        .expect(404);

      const result = await post().expect(200);

      expect(result.body.ball).toMatchObject({
        type: "ball",
        matchId,
        seq: 1
      });

      expect(await count()).toBe(1);

      const replay = await request(app)
        .get(`/api/matches/${matchId}/balls?since=0`)
        .expect(200);

      expect(replay.body.balls).toEqual([
        result.body.ball
      ]);

      await db.user.update({
        where,
        data: { role: "fan" }
      });

      await post().expect(403);

      expect(await count()).toBe(1);
    }, 15000);

    it("rejects invalid cursors and unknown matches", async () => {
      const path = "/api/matches/missing/balls";

      for (const value of [
        "-1",
        "1.5",
        "abc",
        "",
        "2147483648",
        "1&since=2"
      ]) {
        const res = await request(app)
          .get(path + "?since=" + value)
          .expect(400);

        expect(res.body.error.code).toBe("INVALID_SINCE");
      }

      await request(app)
        .get(path + "?since=0")
        .expect(404);
    });
  }
);