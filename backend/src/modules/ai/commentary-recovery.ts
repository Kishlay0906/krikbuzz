import type {
  PrismaClient
} from "../../generated/prisma/client.js";

export function createRecovery() {
  let next = 0;

  return async function recover(db: PrismaClient) {
    if (Date.now() < next) return;

    next = Date.now() + 60_000;

    await db.$executeRaw`
      WITH candidates AS (
        SELECT j.job_key
        FROM background_jobs j

        JOIN deliveries d
          ON j.job_key =
            'commentary:' || d.match_id || ':' || d.seq

        WHERE j.type = 'commentary'
          AND j.status = 'failed'
          AND j.last_error =
            'Awaiting verified AI commentary'
          AND j.attempts = j.max_attempts
          AND j.attempts < 5
          AND j.updated_at <=
            NOW() - INTERVAL '5 minutes'
          AND d.commentary IS NULL

        ORDER BY j.updated_at, j.job_key

        LIMIT 6

        FOR UPDATE OF j SKIP LOCKED
      )

      UPDATE background_jobs j

      SET
        status = 'pending',
        max_attempts = attempts + 1,
        available_at = NOW(),
        updated_at = NOW(),
        lease_token = NULL,
        lease_until = NULL,
        last_error = NULL

      FROM candidates c

      WHERE j.job_key = c.job_key
    `;
  };
}