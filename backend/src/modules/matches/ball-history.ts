import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";

export function parseSince(value: unknown): number {
  if (value === undefined) {
    return 0;
  }

  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) {
    throw new AppError(
      400,
      "INVALID_SINCE",
      "Expected a non-negative integer"
    );
  }

  const since = Number(value);

  if (since > 2_147_483_647) {
    throw new AppError(
      400,
      "INVALID_SINCE",
      "Sequence exceeds the database limit"
    );
  }

  return since;
}

export async function readBallsSince(
  db: PrismaClient,
  matchId: string,
  since: number,
  through = 2_147_483_647
) {
  const rows = await db.delivery.findMany({
    where: {
      matchId,
      seq: {
        gt: since,
        lte: through
      }
    },
    orderBy: {
      seq: "asc"
    },
    select: {
      matchId: true,
      seq: true,
      cycleId: true,
      innings: true,
      over: true,
      batterId: true,
      bowlerId: true,
      batRuns: true,
      extras: true,
      extraType: true,
      isLegal: true,
      wicket: true,
      scoreAfter: true,
      commentary: true,
      createdAt: true
    }
  });

  if (rows.length === 0) {
    const match = await db.match.findUnique({
      where: {
        id: matchId
      },
      select: {
        id: true
      }
    });

    if (!match) {
      throw new AppError(
        404,
        "MATCH_NOT_FOUND",
        "Match not found"
      );
    }
  }

 const keys = rows
  .slice(-12)
  .filter(row => row.commentary)
  .map(row => `commentary:${matchId}:${row.seq}`);

const sources = new Map<string, string>();

if (keys.length) {
  const jobs = await db.backgroundJob.findMany({
    where: {
      jobKey: {
        in: keys
      },
      type: "commentary",
      status: "succeeded"
    },

    select: {
      jobKey: true,
      result: true
    }
  });

  for (const { jobKey, result } of jobs) {
    if (
      !result ||
      typeof result !== "object" ||
      Array.isArray(result)
    ) {
      continue;
    }

    const source = result.source;

    if (
      source === "groq" ||
      source === "gemini" ||
      source === "cache"
    ) {
      sources.set(jobKey, source);
    }
  }
}

return rows.map(row => ({
  type: "ball" as const,
  ...row,

  commentarySource: sources.get(
    `commentary:${matchId}:${row.seq}`
  )
}));
}