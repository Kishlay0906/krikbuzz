import type { ScoreSnapshot, TeamSide } from "./cricket.types.js";

export type MatchResult =
  | { type: "tie" }
  | {
      type: "win";
      winner: TeamSide;
      by: "runs" | "wickets";
      margin: number;
    };

export function runRate(runs: number, legalBalls: number): number | null {
  return legalBalls === 0 ? null : (runs * 6) / legalBalls;
}

export function formatRunRate(runs: number, legalBalls: number): string {
  return runRate(runs, legalBalls)?.toFixed(2) ?? "—";
}

export function getMatchResult(state: ScoreSnapshot): MatchResult | null {
  if (state.status !== "completed" || state.innings !== 2) {
    return null;
  }

  if (state.runs >= state.target) {
    return {
      type: "win",
      winner: state.battingSide,
      by: "wickets",
      margin: 10 - state.wickets
    };
  }

  const firstInningsRuns = state.target - 1;

  if (state.runs === firstInningsRuns) {
    return { type: "tie" };
  }

  return {
    type: "win",
    winner: state.battingSide === "home" ? "away" : "home",
    by: "runs",
    margin: firstInningsRuns - state.runs
  };
}