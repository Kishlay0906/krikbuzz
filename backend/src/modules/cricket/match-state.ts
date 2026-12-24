import { enqueueJob } from "../../jobs/job-queue.js";
import type {
  Prisma,
  PrismaClient
} from "../../generated/prisma/client.js";

import type {
  CricketState,
  Delivery,
  TeamSide
} from "./cricket.types.js";

export async function loadMatchState(
  db: PrismaClient,
  matchId: string
): Promise<CricketState> {
  const match = await db.match.findUniqueOrThrow({
    where: { id: matchId },
    include: {
      players: {
        orderBy: { battingOrder: "asc" },
        select: {
          id: true,
          side: true,
          battingOrder: true
        }
      }
    }
  });

  function lineup(side: TeamSide) {
    const players = match.players.filter((p) => p.side === side);

    if (
      players.length !== 11 ||
      players.some((p, i) => p.battingOrder !== i + 1)
    ) {
      throw new Error(`Invalid ${side} lineup`);
    }

    return players.map((p) => p.id);
  }

  const base = {
    matchId,
    cycleId: match.cycleId,
    lastSeq: match.lastSeq,
    status: match.status,
    oversPerInnings: match.oversPerInnings,
    battingSide: match.battingSide,
    runs: match.runs,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
    strikerId: match.strikerId,
    nonStrikerId: match.nonStrikerId,
    lineups: {
      home: lineup("home"),
      away: lineup("away")
    }
  };

  if (match.innings === 1 && match.target === null) {
    return {
      ...base,
      innings: 1,
      target: null
    };
  }

  if (match.innings === 2 && match.target !== null) {
    return {
      ...base,
      innings: 2,
      target: match.target
    };
  }

  throw new Error("Invalid innings and target");
}

export async function updateOver(
  tx: Prisma.TransactionClient,
  state: CricketState,
  ball: Delivery,
  next: CricketState
) {
  const { matchId, cycleId, innings } = state;

  const key = {
    matchId,
    cycleId,
    innings
  };

  const number = Math.floor(state.legalBalls / 6) + 1;

  const previous = state.legalBalls % 6;

  const legalBalls = previous + Number(ball.isLegal);

  const ended =
    next.innings !== innings || next.status === "completed";

  const updated = await tx.over.updateMany({
    where: {
      ...key,
      number,
      status: {
        in: ["open", "started"]
      },
      legalBalls: previous
    },
    data: {
      status:
        legalBalls === 6
          ? "closed"
          : ended
            ? "voided"
            : "started",

      legalBalls,

      totalRuns: {
        increment: ball.batRuns + ball.extras
      }
    }
  });

  if (updated.count !== 1) {
    throw new Error("Stale over state");
  }
    if (legalBalls === 6) {
    await enqueueJob(
      tx,
      "scoreOver",
      `score:${matchId}:${cycleId}:${innings}:${number}`,
      {
        matchId,
        cycleId,
        innings,
        over: number
      }
    );
  }

  if (ended) {
    await enqueueJob(
      tx,
      "inningsSummary",
      `summary:${matchId}:${cycleId}:${innings}`,
      key
    );

    await tx.over.updateMany({
      where: { ...key, status: "open" },
      data: { status: "voided" }
    });
  }

  if (next.status === "completed") {
    return;
  }

  const upcoming = ended ? 1 : number + 1;

  if (upcoming > state.oversPerInnings) {
    return;
  }

  await tx.over.createMany({
    data: [
      {
        matchId,
        cycleId,
        innings: next.innings,
        number: upcoming
      }
    ],
    skipDuplicates: true
  });
}