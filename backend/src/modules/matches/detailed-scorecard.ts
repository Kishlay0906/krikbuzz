import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";
import { getMatchResult } from "../cricket/scorecard.js";

function rate(runs: number, balls: number, scale: number) {
  return balls === 0 ? null : Number(((runs * scale) / balls).toFixed(2));
}

function overs(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export async function readScorecard(db: PrismaClient, matchId: string) {
  const match = await db.match.findUnique({
    where: { id: matchId },
    include: {
      players: {
        orderBy: { battingOrder: "asc" },
        select: { id: true, name: true, side: true }
      }
    }
  });

  if (!match) {
    throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");
  }

  const { cycleId, lastSeq, players, battingSide, target } = match;

  const balls = await db.delivery.findMany({
    where: { matchId, cycleId, seq: { lte: lastSeq } },
    select: {
      innings: true,
      batterId: true,
      bowlerId: true,
      batRuns: true,
      extras: true,
      extraType: true,
      isLegal: true,
      wicket: true
    }
  });

  const otherSide = battingSide === "home" ? "away" : "home";

  const innings = Array.from({ length: match.innings }, (_, i) => {
    const number = i + 1;
    const side = number === match.innings ? battingSide : otherSide;

    const extras = {
      wide: 0,
      noBall: 0,
      bye: 0,
      legBye: 0,
      total: 0
    };

    let runs = 0;
    let wickets = 0;
    let legalBalls = 0;

    const batters = new Map(
      players.filter(p => p.side === side).map(p => [
        p.id,
        {
          id: p.id,
          name: p.name,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          out: false
        }
      ])
    );

    const bowlers = new Map(
      players.filter(p => p.side !== side).map(p => [
        p.id,
        {
          id: p.id,
          name: p.name,
          deliveries: 0,
          legalBalls: 0,
          runs: 0,
          wickets: 0
        }
      ])
    );

    for (const ball of balls) {
      if (ball.innings !== number) continue;

      const batter = batters.get(ball.batterId);
      const bowler = bowlers.get(ball.bowlerId);

      if (!batter || !bowler) {
        throw new Error("Invalid scorecard player");
      }

      const { batRuns, extraType } = ball;

      runs += batRuns + ball.extras;
      extras.total += ball.extras;

      if (extraType !== "none") {
        extras[extraType] += ball.extras;
      }

      batter.runs += batRuns;

      if (extraType !== "wide") batter.balls++;
      if (batRuns === 4) batter.fours++;
      if (batRuns === 6) batter.sixes++;

      bowler.deliveries++;
      bowler.runs += batRuns;

      if (extraType === "wide" || extraType === "noBall") {
        bowler.runs += ball.extras;
      }

      if (ball.isLegal) {
        legalBalls++;
        bowler.legalBalls++;
      }

      if (ball.wicket) {
        wickets++;
        bowler.wickets++;
        batter.out = true;
      }
    }

    const batting = [...batters.values()].map(b => ({
      ...b,
      strikeRate: rate(b.runs, b.balls, 100)
    }));

    const bowling = [...bowlers.values()]
      .filter(b => b.deliveries > 0)
      .map(b => ({
        ...b,
        overs: overs(b.legalBalls),
        economy: rate(b.runs, b.legalBalls, 6)
      }));

    return {
      number,
      battingSide: side,
      runs,
      wickets,
      legalBalls,
      overs: overs(legalBalls),
      runRate: rate(runs, legalBalls, 6),
      extras,
      batting,
      bowling
    };
  });

  const result =
    match.innings === 2 && target !== null
      ? getMatchResult({ ...match, matchId, innings: 2, target })
      : null;

  return {
    matchId,
    cycleId,
    lastSeq,
    status: match.status,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    currentInnings: match.innings,
    oversPerInnings: match.oversPerInnings,
    strikerId: match.strikerId,
    nonStrikerId: match.nonStrikerId,
    target,
    result,
    innings
  };
}