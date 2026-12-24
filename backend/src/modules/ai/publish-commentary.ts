import type {
  PrismaClient
} from "../../generated/prisma/client.js";

import {
  completeJob,
  type ClaimedJob
} from "../../jobs/job-queue.js";

import {
  matchRooms
} from "../../realtime/match-rooms.js";

import type {
  CommentaryResult
} from "./commentary-worker.js";

export async function saveAndPublishCommentary(
  db: PrismaClient,
  job: ClaimedJob,
  result: CommentaryResult
) {
  const {
    matchId,
    seq,
    line,
    source
  } = result;

  if (job.jobKey !== `commentary:${matchId}:${seq}`) {
    throw new Error("Commentary result does not match job");
  }

  await db.$transaction(async tx => {
    await completeJob(tx, job);

    await tx.delivery.update({
      where: {
        matchId_seq: {
          matchId,
          seq
        },
        commentary: null
      },
      data: {
        commentary: line
      },
      select: {
        seq: true
      }
    });

    await tx.backgroundJob.update({
      where: {
        jobKey: job.jobKey
      },
      data: {
        result: {
          source
        }
      },
      select: {
        jobKey: true
      }
    });
  });

  try {
    matchRooms.publish({
      type: "commentary",
      matchId,
      seq,
      commentary: line,
      source
    });
  } catch (error) {
    console.error(
      "[commentary] Broadcast failed after commit",
      job.jobKey,
      error
    );
  }
}