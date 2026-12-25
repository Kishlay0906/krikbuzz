import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";

const querySchema = z.strictObject({
  cycleId: z.string()
    .regex(/^[1-9]\d{0,9}$/)
    .transform(Number)
    .pipe(z.int32().positive())
    .optional()
});

const summarySchema = z.strictObject({
  type: z.literal("inningsSummary"),
  matchId: z.string(),
  cycleId: z.int32().positive(),
  innings: z.union([z.literal(1), z.literal(2)]),
  source: z.enum(["gemini", "groq", "fallback"]),
  highlights: z.array(z.string().min(1)).length(3)
});

export async function readSummaryHistory(
  db: PrismaClient,
  matchId: string,
  query: unknown
) {
  const parsed = querySchema.safeParse(query);

  if (!parsed.success) {
    throw new AppError(
      400,
      "INVALID_SUMMARY_QUERY",
      "Use a positive integer cycleId."
    );
  }

  const match = await db.match.findUnique({
    where: { id: matchId },
    select: { cycleId: true }
  });

  if (!match) {
    throw new AppError(
      404,
      "MATCH_NOT_FOUND",
      "Match not found"
    );
  }

  const cycleId = parsed.data.cycleId ?? match.cycleId;

  if (cycleId > match.cycleId) {
    throw new AppError(
      404,
      "CYCLE_NOT_FOUND",
      "Match cycle not found"
    );
  }

  const prefix = `summary:${matchId}:${cycleId}:`;

  const rows = await db.backgroundJob.findMany({
    where: {
      jobKey: {
        in: [prefix + "1", prefix + "2"]
      },
      type: "inningsSummary",
      status: "succeeded"
    },
    orderBy: {
      jobKey: "asc"
    },
    select: {
      jobKey: true,
      result: true
    }
  });

  const summaries = rows.map(row => {
    const event = summarySchema.parse(row.result);

    if (
      event.matchId !== matchId ||
      event.cycleId !== cycleId ||
      row.jobKey !== prefix + event.innings
    ) {
      throw new Error("Stored summary does not match its job");
    }

    return event;
  });

  return {
    matchId,
    cycleId,
    summaries
  };
}