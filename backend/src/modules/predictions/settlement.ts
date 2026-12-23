import { readLeaderboard } from "./leaderboard.js";
import { matchRooms } from "../../realtime/match-rooms.js";
import { z } from "zod";

import type { PrismaClient } from "../../generated/prisma/client.js";

import {
  claimJob,
  completeJob
} from "../../jobs/job-queue.js";

import { scorePrediction } from "./prediction-scoring.js";

const payloadSchema = z.strictObject({
  matchId: z.string().min(1),
  cycleId: z.int32().positive(),
  innings: z.literal([1, 2]),
  over: z.int32().positive()
});

export async function settleNextOver(db: PrismaClient) {
  const job = await claimJob(db, "scoreOver");

  if (!job) return;

  const key = payloadSchema.parse(job.payload);

  const { over: number, ...scope } = key;

  const updated = await db.$transaction(async tx => {
    const over = await tx.over.findUniqueOrThrow({
      where: {
        matchId_cycleId_innings_number: {
          ...scope,
          number
        }
      },
      select: {
        status: true,
        totalRuns: true
      }
    });

    if (over.status !== "closed") {
      throw new Error("Expected a closed over");
    }

    let count = 0;

    for (const bucket of ["low", "medium", "high"] as const) {
      const points = scorePrediction(bucket, over);

      if (points === null) {
        throw new Error("Missing prediction score");
      }

      const result = await tx.prediction.updateMany({
        where: {
          ...key,
          bucket,
          points: null
        },
        data: {
          points
        }
      });

      count += result.count;
    }

    await completeJob(tx, job);

    return count;
  });

  console.log(
    `[scoring] ${job.jobKey} updated=${updated}`
  );
    if (matchRooms.size(key.matchId) === 0) return;

  try {
    const board = await readLeaderboard(db, key.matchId);

    if (board.cycleId !== key.cycleId) return;

    matchRooms.publish({
      type: "leaderboard",
      ...board
    });
  } catch (error) {
    console.error(
      "[leaderboard] Broadcast failed",
      job.jobKey,
      error
    );
  }
}

export function startScoringWorker(db: PrismaClient) {
  let active: Promise<void> | undefined;

  const timer = setInterval(() => {
    if (active) return;

    active = settleNextOver(db)
      .catch(error => {
        console.error("[scoring] Settlement failed", error);
      })
      .finally(() => {
        active = undefined;
      });
  }, 500);

  return async () => {
    clearInterval(timer);
    await active;
  };
}