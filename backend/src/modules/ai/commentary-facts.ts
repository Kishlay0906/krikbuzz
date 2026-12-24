import { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.js";

const jobSchema = z.strictObject({
  matchId: z.string().min(1),
  seq: z.int32().positive()
});

export async function readCommentaryFacts(
  db: PrismaClient,
  payload: unknown
) {
  const key = jobSchema.parse(payload);

  const ball = await db.delivery.findUniqueOrThrow({
    where: {
      matchId_seq: key
    },
    select: {
      innings: true,
      over: true,
      batter: {
        select: {
          name: true
        }
      },
      bowler: {
        select: {
          name: true
        }
      },
      batRuns: true,
      extras: true,
      extraType: true,
      isLegal: true,
      wicket: true
    }
  });

  const facts = {
    innings: ball.innings,
    over: ball.over,
    batter: ball.batter.name,
    bowler: ball.bowler.name,
    batRuns: ball.batRuns,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.batRuns + ball.extras,
    isLegal: ball.isLegal,
    wicket: ball.wicket
  };

  return { key, facts };
}

export type CommentaryFacts =
  Awaited<ReturnType<typeof readCommentaryFacts>>["facts"];