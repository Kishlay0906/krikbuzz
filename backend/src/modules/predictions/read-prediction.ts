import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";
import { getPredictionWindow } from "./prediction-window.js";

const labels = {
  low: "0-5",
  medium: "6-10",
  high: "11+"
} as const;

export async function readPrediction(
  db: PrismaClient,
  matchId: string,
  userId: string
) {
  return db.$transaction(
    async tx => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        select: {
          id: true,
          cycleId: true,
          lastSeq: true,
          innings: true,
          status: true,
          legalBalls: true,
          oversPerInnings: true
        }
      });

      if (!match) {
        throw new AppError(
          404,
          "MATCH_NOT_FOUND",
          "Match not found"
        );
      }

      const base = {
        matchId,
        cycleId: match.cycleId,
        lastSeq: match.lastSeq
      };

      const target = await getPredictionWindow(tx, match);

      if (!target) {
        return {
          ...base,
          window: null
        };
      }

      const pick = await tx.prediction.findUnique({
        where: {
          matchId_cycleId_innings_over_userId: {
            matchId,
            ...target,
            userId
          }
        },
        select: {
          bucket: true
        }
      });

      return {
        ...base,
        window: {
          innings: target.innings,
          over: target.over,
          bucket: pick ? labels[pick.bucket] : null
        }
      };
    },
    {
      isolationLevel: "RepeatableRead"
    }
  );
}