import type { AskStats } from "./ask.stats.js";

import type {
  CommentaryFacts
} from "../ai/commentary-facts.js";

const periods = {
  match: "in the match",
  current: "in this innings",
  first: "in the first innings",
  second: "in the second innings"
};

const labels = {
  wickets: ["wicket", "wickets"],
  fours: ["four", "fours"],
  sixes: ["six", "sixes"],
  boundaries: ["boundary", "boundaries"],
  extras: ["extra", "extras"]
} as const;

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

function lastBall(f: CommentaryFacts) {
  const start = `${f.bowler} to ${f.batter} — `;

  if (f.wicket) {
    return start + "wicket!";
  }

  if (f.extraType === "noBall") {
    return start +
      `no-ball, ${f.batRuns} off the bat, ${f.totalRuns} in total.`;
  }

  if (f.extraType !== "none") {
    const noun = {
      wide: "wide",
      bye: "bye",
      legBye: "leg bye"
    }[f.extraType];

    return start + count(f.extras, noun) + ".";
  }

  return start + (
    f.batRuns === 0
      ? "dot ball."
      : count(f.batRuns, "run") + "."
  );
}

export function formatAskAnswer(
  s: AskStats
): string | null {
  if (s === null) return null;

  switch (s.intent) {
    case "score":
    case "overs": {
      const overs =
        s.overs === "1.0"
          ? "1 over"
          : `${s.overs} overs`;

      return s.intent === "score"
        ? `${s.team} are ${s.runs}/${s.wickets} after ${overs}.`
        : `${s.team} have faced ${overs}.`;
    }

    case "run_rate":
      return `${s.team}'s run rate is ${s.rate.toFixed(2)} per over.`;

    case "target":
      return `The target is ${count(s.target, "run")}.`;

    case "runs_needed":
      return `${s.team} need ${count(s.runs, "run")} from ${count(s.balls, "ball")}.`;

    case "required_run_rate":
      return s.rate === null
        ? null
        : `${s.team} need ${s.rate.toFixed(2)} runs per over.`;

    case "current_batters":
      return `${s.striker} is on strike. ${s.partner} is at the other end.`;

    case "match_result": {
      const r = s.result;

      if (r.type === "tie") {
        return "The match ended in a tie.";
      }

      const winner =
        r.winner === "home" ? s.home : s.away;

      return `${winner} won by ${count(
        r.margin,
        r.by === "runs" ? "run" : "wicket"
      )}.`;
    }

    case "last_ball":
      return lastBall(s.facts);

    case "top_scorer":
    case "most_wickets": {
      if (!s.names.length) return null;

      const names = new Intl.ListFormat("en")
        .format(s.names);

      const tied = s.names.length > 1;

      const unit =
        s.intent === "top_scorer"
          ? "run"
          : "wicket";

      const verb =
        tied ? "share the lead" : "leads";

      return `${names} ${verb} ${periods[s.scope]} with ${count(
        s.value,
        unit
      )}${tied ? " each" : ""}.`;
    }

    case "wickets":
    case "fours":
    case "sixes":
    case "boundaries":
    case "extras": {
      const one = s.value === 1;

      const noun = labels[s.intent][one ? 0 : 1];

      return `There ${one ? "has" : "have"} been ${s.value} ${noun} ${periods[s.scope]}.`;
    }
  }
}