import type { PrismaClient } from "../../generated/prisma/client.js";
import { claimJob, completeJob } from "../../jobs/job-queue.js";
import { matchRooms } from "../../realtime/match-rooms.js";
import { readInningsFacts } from "./innings-facts.js";
import { generateInningsSummary } from "./innings-summary.js";

export async function processNextSummary(db: PrismaClient) {
  const job = await claimJob(db, "inningsSummary");

  if (!job) return;

  const facts = await readInningsFacts(db, job.payload);

  if (!facts) {
    throw new Error("Completed innings facts unavailable");
  }

  const { matchId, cycleId, innings } = facts.key;

  if (job.jobKey !== `summary:${matchId}:${cycleId}:${innings}`) {
    throw new Error("Summary job key mismatch");
  }

  const { source, highlights } =
    await generateInningsSummary(facts);

  const event = {
    type: "inningsSummary",
    matchId,
    cycleId,
    innings,
    source,
    highlights: [...highlights]
  };

  await db.$transaction(async tx => {
    await completeJob(tx, job);

    await tx.backgroundJob.update({
      where: {
        jobKey: job.jobKey
      },
      data: {
        result: event
      },
      select: {
        jobKey: true
      }
    });
  });

  try {
    matchRooms.publish(event);
  } catch (error) {
    console.error(
      "[summary] Broadcast failed after commit",
      job.jobKey,
      error
    );
  }
}

export function startSummaryWorker(db: PrismaClient) {
  let active: Promise<void> | undefined;

  const timer = setInterval(() => {
    if (active) return;

    active = processNextSummary(db)
      .catch(error => {
        console.error(
          "[summary] Job processing failed",
          error
        );
      })
      .finally(() => {
        active = undefined;
      });
  }, 1000);

  return async () => {
    clearInterval(timer);
    await active;
  };
}