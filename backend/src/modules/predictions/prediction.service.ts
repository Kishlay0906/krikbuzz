import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";
import {
  getPredictionWindow,
  type MatchState
} from "./prediction-window.js";
import type { PredictionInput } from "./prediction.schema.js";

const buckets = {
  "0-5": "low",
  "6-10": "medium",
  "11+": "high"
} as const;

export function submitPrediction(
  db: PrismaClient,
  matchId: string,
  userId: string,
  input: PredictionInput
) {
  return db.$transaction(async (tx) => {
    const [match] = await tx.$queryRaw<MatchState[]>`
      SELECT
        id,
        cycle_id AS "cycleId",
        innings,
        status,
        legal_balls AS "legalBalls",
        overs_per_innings AS "oversPerInnings"
      FROM matches
      WHERE id = ${matchId}
      FOR SHARE
    `;

    if (!match) {
      throw new AppError(
        404,
        "MATCH_NOT_FOUND",
        "Match not found"
      );
    }

    const window = await getPredictionWindow(tx, match);

    if (
      !window ||
      window.innings !== input.innings ||
      window.over !== input.over
    ) {
      throw new AppError(
        409,
        "PREDICTION_LOCKED",
        "This over is not open for predictions"
      );
    }

    const result = await tx.prediction.createMany({
      data: [
        {
          matchId,
          userId,
          ...window,
          bucket: buckets[input.bucket]
        }
      ],
      skipDuplicates: true
    });

    if (result.count === 0) {
      throw new AppError(
        409,
        "DUPLICATE_PREDICTION",
        "You already predicted this over."
      );
    }

    return {
      matchId,
      ...window,
      bucket: input.bucket
    };
  });
}