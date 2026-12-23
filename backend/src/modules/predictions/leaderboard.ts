import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";

type Leaderboard = {
  cycleId: number;
  leaderboard: {
    rank: number;
    userId: string;
    name: string;
    points: number;
  }[];
};

export async function readLeaderboard(
  db: PrismaClient,
  matchId: string
) {
  const [result] = await db.$queryRaw<Leaderboard[]>`
    WITH ranked AS (
      SELECT
        u.id AS "userId",
        u.name,
        SUM(p.points) AS points,
        RANK() OVER (
          ORDER BY SUM(p.points) DESC
        ) AS rank
      FROM predictions p
      JOIN matches m
        ON m.id = p.match_id
        AND m.cycle_id = p.cycle_id
      JOIN users u
        ON u.id = p.user_id
      WHERE m.id = ${matchId}
        AND p.points IS NOT NULL
      GROUP BY u.id, u.name
    )
    SELECT
      m.cycle_id AS "cycleId",
      COALESCE((
        SELECT jsonb_agg(
          r ORDER BY r.rank, r.name, r."userId"
        )
        FROM ranked r
      ), '[]'::jsonb) AS leaderboard
    FROM matches m
    WHERE m.id = ${matchId}
  `;

  if (!result) {
    throw new AppError(
      404,
      "MATCH_NOT_FOUND",
      "Match not found"
    );
  }

  return {
    matchId,
    ...result
  };
}