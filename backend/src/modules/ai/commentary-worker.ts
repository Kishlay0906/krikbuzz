import type {
  PrismaClient
} from "../../generated/prisma/client.js";

import {
  claimJob,
  type ClaimedJob
} from "../../jobs/job-queue.js";

import {
  readCommentaryFacts
} from "./commentary-facts.js";

import {
  generateCommentary
} from "./commentary.js";

export type CommentaryResult = {
  matchId: string;
  seq: number;
  line: string;
  source: "gemini" | "groq" | "fallback";
};

type Finish = (
  job: ClaimedJob,
  result: CommentaryResult
) => Promise<void>;

export async function processNextCommentary(
  db: PrismaClient,
  finish: Finish
) {
  const job = await claimJob(db, "commentary");

  if (!job) return;

  const { key, facts } = await readCommentaryFacts(
    db,
    job.payload
  );

  if (
    job.jobKey !== `commentary:${key.matchId}:${key.seq}`
  ) {
    throw new Error("Commentary job key mismatch");
  }

  const result = await generateCommentary(facts);

  await finish(job, {
    ...key,
    ...result
  });
}

export function startCommentaryWorker(
  db: PrismaClient,
  finish: Finish
) {
  const active = new Set<Promise<void>>();

  const timer = setInterval(() => {
    if (active.size >= 3) return;

    const task = processNextCommentary(db, finish)
      .catch(error => {
        console.error(
          "[commentary] Job processing failed",
          error
        );
      })
      .finally(() => {
        active.delete(task);
      });

    active.add(task);
  }, 500);

  return async () => {
    clearInterval(timer);

    await Promise.all(active);
  };
}