import { notifyWicket } from "../push/notify-wicket.js";
import { enqueueJob } from "../../jobs/job-queue.js";
import { matchRooms } from "../../realtime/match-rooms.js";
import { updateOver } from "./match-state.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { playDelivery } from "./apply-ball.js";
import type { CricketState, Delivery } from "./cricket.types.js";

export async function persistDelivery(
  db: PrismaClient,
  state: CricketState,
  ball: Delivery
) {
  const { matchId, cycleId, innings, strikerId } = state;

  if (!strikerId) {
    throw new Error("Missing striker");
  }

  const { scored, next } = playDelivery(state, ball);

  const { lineups, ...scoreAfter } = scored;

  const fielding =
    state.battingSide === "home" ? "away" : "home";

  if (!lineups[fielding].includes(ball.bowlerId)) {
    throw new Error("Bowler must belong to the fielding team");
  }

  const over = Math.floor(state.legalBalls / 6) + 1;

    const result = await db.$transaction(async (tx) => {
    const updated = await tx.match.updateMany({
      where: {
        id: matchId,
        cycleId,
        lastSeq: state.lastSeq,
        status: state.status,
        innings,
        strikerId
      },
      data: {
        lastSeq: next.lastSeq,
        status: next.status,
        innings: next.innings,
        battingSide: next.battingSide,
        runs: next.runs,
        wickets: next.wickets,
        legalBalls: next.legalBalls,
        target: next.target,
        strikerId: next.strikerId,
        nonStrikerId: next.nonStrikerId
      }
    });

    if (updated.count !== 1) {
      throw new Error("Stale match state");
    }

    const delivery = await tx.delivery.create({
      data: {
        matchId,
        cycleId,
        innings,
        over,
        seq: scored.lastSeq,
        batterId: strikerId,
        ...ball,
        scoreAfter
      }
    });
    await enqueueJob(
      tx,
      "commentary",
      `commentary:${matchId}:${delivery.seq}`,
      {
        matchId,
        seq: delivery.seq
      }
    );

    await updateOver(tx, state, ball, next);

    return { delivery, next };
  });

  try {
    matchRooms.publish({
      type: "ball",
      ...result.delivery
    });
  } catch (error) {
    console.error("[ws] Broadcast failed after commit", {
      matchId,
      seq: result.delivery.seq,
      error
    });
  }
  if (ball.wicket) {
  void notifyWicket(db, scoreAfter).catch(() => {
    console.warn("[push] Wicket alert failed");
  });
}

  return result;
}