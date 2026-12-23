import type { Match, Prisma } from "../../generated/prisma/client.js";

export type MatchState = Pick<
  Match,
  "id" | "cycleId" | "innings" | "status" | "legalBalls" | "oversPerInnings"
>;

export async function getPredictionWindow(
  db: Prisma.TransactionClient,
  match: MatchState
) {
  if (match.status === "completed") return null;

  const current = Math.floor(match.legalBalls / 6) + 1;

  const limit = Math.min(current + 1, match.oversPerInnings);

  const overs = await db.over.findMany({
    where: {
      matchId: match.id,
      cycleId: match.cycleId,
      innings: match.innings,
      number: {
        gte: current,
        lte: limit
      }
    },
    select: {
      number: true,
      status: true
    },
    orderBy: {
      number: "asc"
    }
  });

  const [first, second] = overs;

  if (first?.number !== current) return null;

  const target = first.status === "started" ? second : first;

  if (target?.status !== "open") return null;

  return {
    cycleId: match.cycleId,
    innings: match.innings,
    over: target.number
  };
}