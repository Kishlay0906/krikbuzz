
import { matchRooms } from "../../realtime/match-rooms.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { CricketState } from "./cricket.types.js";

export async function restartDemo(
  db: PrismaClient,
  state: CricketState
): Promise<CricketState> {
  if (state.matchId !== "demo" || state.status !== "completed") {
    throw new Error("Only a completed demo can restart");
  }

  const [strikerId, nonStrikerId] = state.lineups.home;

  if (!strikerId || !nonStrikerId || strikerId === nonStrikerId) {
    throw new Error("Invalid opening pair");
  }

  const reset = {
    cycleId: state.cycleId + 1,
    status: "scheduled",
    innings: 1,
    battingSide: "home",
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    target: null,
    strikerId,
    nonStrikerId
  } as const;

  await db.$transaction(async (tx) => {
    const updated = await tx.match.updateMany({
      where: {
        id: state.matchId,
        status: "completed",
        cycleId: state.cycleId,
        lastSeq: state.lastSeq
      },
      data: reset
    });

    if (updated.count !== 1) {
      throw new Error("Stale demo restart");
    }

    await tx.over.create({
      data: {
        matchId: state.matchId,
        cycleId: reset.cycleId,
        innings: 1,
        number: 1
      }
    });
  });
    matchRooms.publish({
    type: "leaderboard",
    matchId: state.matchId,
    cycleId: reset.cycleId,
    leaderboard: []
  });

  return {
    ...state,
    ...reset
  };
}