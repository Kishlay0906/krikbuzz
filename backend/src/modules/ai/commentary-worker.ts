import {
  createRecovery
} from "./commentary-recovery.js";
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
  commentaryTemplate,
  generateCommentary
} from "./commentary.js";

import {
  createCommentaryBuffer
} from "./commentary-buffer.js";

const recover = createRecovery();

export type CommentaryResult = {
  matchId: string;
  seq: number;
  line: string;
  source: "gemini" | "groq" | "cache" | "fallback";
};

type Finish = (
  job: ClaimedJob,
  result: CommentaryResult
) => Promise<void>;

export async function processNextCommentary(
  db: PrismaClient,
  finish: Finish,
  queue?: ReturnType<typeof createCommentaryBuffer>
) {
  const job = await claimJob(db, "commentary");

  if (!job) return;

  const { key, facts } = await readCommentaryFacts(
    db,
    job.payload
  );

  if (
    job.jobKey !==
    `commentary:${key.matchId}:${key.seq}`
  ) {
    throw new Error("Commentary job key mismatch");
  }
const template = queue
  ? commentaryTemplate(facts)
  : null;

if (template) {
  const rows = await db.commentaryTemplate
    .findMany({
      where: {
        eventKey: template.key
      },
      orderBy: {
        variant: "asc"
      }
    })
    .catch(() => {
      console.warn("[commentary] Cache read failed");
      return [];
    });

  for (let i = 0; i < rows.length; i++) {
    const row = rows[
      (key.seq + i) % rows.length
    ];

    if (!row) continue;

    const line = template.render(row);

    if (!line) continue;

    await finish(job, {
      ...key,
      line,
      source: "cache"
    });

    return;
  }
}

  const result = queue
    ? await queue(key.matchId, key.seq, facts)
    : await generateCommentary(facts);

  if (!result || result.source === "fallback") {
    const delay = Math.min(
      3600,
      30 * 2 ** Math.min(job.attempts - 1, 7)
    );

    const changed = await db.$executeRaw`
      UPDATE background_jobs
      SET
        status = CASE
          WHEN attempts < max_attempts
            THEN 'pending'::"JobStatus"
          ELSE 'failed'::"JobStatus"
        END,
        lease_token = NULL,
        lease_until = NULL,
        available_at = NOW() + ${delay} * INTERVAL '1 second',
        last_error = 'Awaiting verified AI commentary',
        updated_at = NOW()
      WHERE job_key = ${job.jobKey}
        AND status = 'running'
        AND lease_token = ${job.leaseToken}::uuid
        AND lease_until > clock_timestamp()
    `;

    if (changed !== 1) {
      throw new Error("Commentary lease lost");
    }

    return;
  }

const variant = template?.encode(result.line);

await finish(job, {
  ...key,
  ...result
});

if (template && variant !== undefined) {
  await db.commentaryTemplate
    .createMany({
      data: [
        {
          eventKey: template.key,
          variant,
          provider: result.source
        }
      ],

      skipDuplicates: true
    })
    .catch(() => {
      console.warn(
        "[commentary] Cache write failed"
      );
    });
}

if (queue) {
  await recover(db);
}
}

export function startCommentaryWorker(
  db: PrismaClient,
  finish: Finish,
  queue?: ReturnType<typeof createCommentaryBuffer>
) {
  const active = new Set<Promise<void>>();

  const timer = setInterval(() => {
    if (active.size >= (queue ? 12 : 3)) {
      return;
    }

    const task = processNextCommentary(
      db,
      finish,
      queue
    )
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