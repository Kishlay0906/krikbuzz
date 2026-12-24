import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";

const inningsKey = z.strictObject({
  matchId: z.string().min(1),
  cycleId: z.int32().positive(),
  innings: z.union([z.literal(1), z.literal(2)])
});

export async function readInningsFacts(
  db: PrismaClient,
  payload: unknown
) {
  const key = inningsKey.parse(payload);

  const match = await db.match.findUniqueOrThrow({
    where: { id: key.matchId },
    select: {
      cycleId: true,
      innings: true,
      status: true
    }
  });

  const finished =
    key.cycleId < match.cycleId ||
    (key.cycleId === match.cycleId &&
      (key.innings < match.innings ||
        match.status === "completed"));

  if (!finished) return null;

  const balls = await db.delivery.findMany({
    where: key,
    orderBy: { seq: "asc" },
    select: {
      over: true,
      batRuns: true,
      extras: true,
      wicket: true,
      isLegal: true,
      batterId: true,
      batter: {
        select: { name: true }
      }
    }
  });

  if (!balls.length) return null;

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;

  const batters = new Map<
    string,
    { name: string; runs: number }
  >();

  const overs = new Map<number, number>();

  for (const ball of balls) {
    const total = ball.batRuns + ball.extras;

    runs += total;
    wickets += Number(ball.wicket);
    legalBalls += Number(ball.isLegal);
    extras += ball.extras;

    overs.set(
      ball.over,
      (overs.get(ball.over) ?? 0) + total
    );

    const batter = batters.get(ball.batterId) ?? {
      name: ball.batter.name,
      runs: 0
    };

    batter.runs += ball.batRuns;

    batters.set(ball.batterId, batter);
  }

  const players = [...batters.values()];

  const best = Math.max(...players.map(p => p.runs));

  const names = players
    .filter(p => p.runs === best)
    .map(p => p.name);

  const peak = Math.max(...overs.values());

  const numbers = [...overs.keys()].filter(
    n => overs.get(n) === peak
  );

  const highlights = [
    {
      kind: "score",
      runs,
      wickets,
      legalBalls
    },
    best > 0
      ? { kind: "top_scorer", names, runs: best } as const
      : { kind: "extras", runs: extras } as const,
    {
      kind: "highest_scoring_over",
      numbers,
      runs: peak
    }
  ] as const;

  return { key, highlights };
}