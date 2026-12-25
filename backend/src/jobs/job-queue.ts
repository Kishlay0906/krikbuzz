import type {
  JobType,
  Prisma,
  PrismaClient
} from "../generated/prisma/client.js";

export type ClaimedJob = {
  jobKey: string;
  payload: Prisma.JsonValue;
  leaseToken: string;
  attempts: number;
};

export async function enqueueJob(
  tx: Prisma.TransactionClient,
  type: JobType,
  jobKey: string,
  payload: Prisma.InputJsonObject
) {
  const result = await tx.backgroundJob.createMany({
    data: [
      {
        jobKey,
        type,
        payload
      }
    ],
    skipDuplicates: true
  });

  return result.count === 1;
}

export async function claimJob(
  db: PrismaClient,
  type: JobType
): Promise<ClaimedJob | null> {
  const [job] = await db.$queryRaw<ClaimedJob[]>`
    WITH exhausted AS (
      UPDATE background_jobs
      SET status = 'failed',
          lease_token = NULL,
          lease_until = NULL,
          last_error = 'Final lease expired',
          updated_at = NOW()
      WHERE type = ${type}::"JobType"
        AND status = 'running'
        AND lease_until <= NOW()
        AND attempts >= max_attempts
    ),
    candidate AS (
      SELECT job_key
      FROM background_jobs
      WHERE type = ${type}::"JobType"
        AND attempts < max_attempts
        AND (
          (status = 'pending' AND available_at <= NOW())
          OR
          (status = 'running' AND lease_until <= NOW())
        )
      ORDER BY available_at, job_key
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    UPDATE background_jobs AS j
    SET status = 'running',
        attempts = j.attempts + 1,
        lease_token = gen_random_uuid(),
        lease_until = NOW() + INTERVAL '30 seconds',
        updated_at = NOW()
    FROM candidate AS c
    WHERE j.job_key = c.job_key
    RETURNING
      j.job_key AS "jobKey",
      j.payload,
      j.lease_token AS "leaseToken",
      j.attempts
  `;

  return job ?? null;
}

export async function completeJob(
  tx: Prisma.TransactionClient,
  job: ClaimedJob
) {
  const count = await tx.$executeRaw`
    UPDATE background_jobs
    SET status = 'succeeded',
        lease_token = NULL,
        lease_until = NULL,
        last_error = NULL,
        updated_at = NOW()
    WHERE job_key = ${job.jobKey}
      AND status = 'running'
      AND lease_token = ${job.leaseToken}::uuid
      AND lease_until > clock_timestamp()
  `;

  if (count !== 1) {
    throw new Error("Job lease lost");
  }
}