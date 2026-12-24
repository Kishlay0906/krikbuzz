import { expect, it } from "vitest";

import {
  formatAskAnswer as answer
} from "../src/modules/ask/ask.answer.js";

it("distinguishes unavailable data from a verified zero", () => {
  expect(answer(null)).toBeNull();

  expect(
    answer({
      intent: "sixes",
      scope: "current",
      value: 0
    })
  ).toBe("There have been 0 sixes in this innings.");
});

it("names both joint top scorers", () => {
  expect(
    answer({
      intent: "top_scorer",
      scope: "first",
      names: ["Arjun", "Kabir"],
      value: 5
    })
  ).toBe(
    "Arjun and Kabir share the lead in the first innings with 5 runs each."
  );
});

it("preserves cricket over notation", () => {
  expect(
    answer({
      intent: "score",
      team: "India",
      runs: 42,
      wickets: 2,
      overs: "4.3"
    })
  ).toBe("India are 42/2 after 4.3 overs.");
});

it("formats a final-ball chase and a missing rate", () => {
  const chase = {
    team: "India",
    runs: 1,
    balls: 1,
    rate: 6
  };

  expect(
    answer({
      intent: "runs_needed",
      ...chase
    })
  ).toBe("India need 1 run from 1 ball.");

  expect(
    answer({
      intent: "required_run_rate",
      ...chase
    })
  ).toBe("India need 6.00 runs per over.");

  expect(
    answer({
      intent: "required_run_rate",
      ...chase,
      rate: null
    })
  ).toBeNull();
});

it("keeps the no-ball penalty separate", () => {
  expect(
    answer({
      intent: "last_ball",
      facts: {
        innings: 1,
        over: 2,
        batter: "Arjun",
        bowler: "Lucas",
        batRuns: 4,
        extras: 1,
        totalRuns: 5,
        extraType: "noBall",
        isLegal: false,
        wicket: false
      }
    })
  ).toBe(
    "Lucas to Arjun — no-ball, 4 off the bat, 5 in total."
  );
});

it("formats wins and ties", () => {
  const match = {
    intent: "match_result",
    home: "India",
    away: "Australia"
  } as const;

  expect(
    answer({
      ...match,
      result: {
        type: "win",
        winner: "away",
        margin: 1,
        by: "wickets"
      }
    })
  ).toBe("Australia won by 1 wicket.");

  expect(
    answer({
      ...match,
      result: {
        type: "tie"
      }
    })
  ).toBe("The match ended in a tie.");
});