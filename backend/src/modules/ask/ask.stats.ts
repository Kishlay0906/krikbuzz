import type {
  PrismaClient
} from "../../generated/prisma/client.js";

import {
  readCommentaryFacts
} from "../ai/commentary-facts.js";

import { runRate } from "../cricket/scorecard.js";

import {
  readScorecard
} from "../matches/detailed-scorecard.js";

import {
  askIntentSchema,
  type AskClassification
} from "./ask.intent.js";

export async function readAskStats(
  db: PrismaClient,
  matchId: string,
  classification: AskClassification
) {
  const { intent, scope } =
    askIntentSchema.parse(classification);

  if (intent === "unsupported") return null;

  const card = await readScorecard(db, matchId);

  const number =
    scope === "first"
      ? 1
      : scope === "second"
        ? 2
        : card.currentInnings;

  const inn = card.innings.find(
    i => i.number === number
  );

  if (!inn) return null;

  const rows =
    scope === "match" ? card.innings : [inn];

  const batting = rows.flatMap(i => i.batting);
  const bowling = rows.flatMap(i => i.bowling);

  const team =
    inn.battingSide === "home"
      ? card.homeTeam
      : card.awayTeam;

  switch (intent) {
    case "target":
      return card.target === null
        ? null
        : { intent, target: card.target } as const;

    case "runs_needed":
    case "required_run_rate": {
      if (
        card.status !== "live" ||
        card.target === null
      ) {
        return null;
      }

      const runs = card.target - inn.runs;

      const balls =
        card.oversPerInnings * 6 - inn.legalBalls;

      if (balls <= 0 || runs <= 0) return null;

      return {
        intent,
        team,
        runs,
        balls,
        rate: runRate(runs, balls)
      } as const;
    }

    case "match_result":
      if (!card.result) return null;

      return {
        intent,
        result: card.result,
        home: card.homeTeam,
        away: card.awayTeam
      } as const;

    case "current_batters": {
      if (card.status !== "live") return null;

      const striker = inn.batting.find(
        p => p.id === card.strikerId
      );

      const partner = inn.batting.find(
        p => p.id === card.nonStrikerId
      );

      if (!striker || !partner) return null;

      return {
        intent,
        striker: striker.name,
        partner: partner.name
      } as const;
    }
  }

  if (!bowling.length) return null;

  switch (intent) {
    case "last_ball": {
      const { facts } = await readCommentaryFacts(
        db,
        {
          matchId,
          seq: card.lastSeq
        }
      );

      return {
        intent,
        facts
      } as const;
    }

    case "score":
      return {
        intent,
        team,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: inn.overs
      } as const;

    case "overs":
      return {
        intent,
        team,
        overs: inn.overs
      } as const;

    case "run_rate":
      return inn.runRate === null
        ? null
        : {
            intent,
            team,
            rate: inn.runRate
          } as const;

    case "top_scorer":
    case "most_wickets": {
      const players =
        intent === "top_scorer"
          ? batting
              .filter(p => p.balls > 0)
              .map(p => ({
                name: p.name,
                value: p.runs
              }))
          : bowling
              .filter(p => p.wickets > 0)
              .map(p => ({
                name: p.name,
                value: p.wickets
              }));

      if (!players.length) return null;

      const value = Math.max(
        ...players.map(p => p.value)
      );

      const names = players
        .filter(p => p.value === value)
        .map(p => p.name);

      return {
        intent,
        scope,
        names,
        value
      } as const;
    }

    case "wickets":
    case "extras":
    case "fours":
    case "sixes":
    case "boundaries": {
      const fours = batting.reduce(
        (n, p) => n + p.fours,
        0
      );

      const sixes = batting.reduce(
        (n, p) => n + p.sixes,
        0
      );

      const totals = {
        fours,
        sixes,
        boundaries: fours + sixes,

        wickets: rows.reduce(
          (n, i) => n + i.wickets,
          0
        ),

        extras: rows.reduce(
          (n, i) => n + i.extras.total,
          0
        )
      };

      return {
        intent,
        scope,
        value: totals[intent]
      } as const;
    }
  }
}

export type AskStats =
  Awaited<ReturnType<typeof readAskStats>>;