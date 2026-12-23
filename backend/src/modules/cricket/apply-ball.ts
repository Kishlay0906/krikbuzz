import type { CricketState, Delivery } from "./cricket.types.js";

export function applyBall(state: CricketState, ball: Delivery): CricketState {
  if (state.status === "completed") {
    throw new Error("Cannot score a completed match");
  }

  if (state.wickets >= 10) {
    throw new Error("Batting team is all out");
  }

  const totalRuns = ball.batRuns + ball.extras;

  const penalty =
    ball.extraType === "wide" || ball.extraType === "noBall" ? 1 : 0;

  const runs = state.runs + totalRuns;

  const wickets = state.wickets + (ball.wicket ? 1 : 0);

  const legalBalls = state.legalBalls + (ball.isLegal ? 1 : 0);

  const overComplete = ball.isLegal && legalBalls % 6 === 0;

  const swap = (totalRuns - penalty) % 2 === 1;

  let strikerId = swap ? state.nonStrikerId : state.strikerId;

  let nonStrikerId = swap ? state.strikerId : state.nonStrikerId;

  if (ball.wicket) {
    if (wickets === 10) {
      strikerId = null;
    } else {
      const lineup = state.lineups[state.battingSide];

      const incoming = lineup[wickets + 1];

      if (!incoming) {
        throw new Error("Missing next batter in lineup");
      }

      strikerId = incoming;
    }
  }

  const inningsContinues =
    wickets < 10 &&
    legalBalls < state.oversPerInnings * 6 &&
    (state.target === null || runs < state.target);

  if (overComplete && inningsContinues) {
    [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
  }

  return {
    ...state,
    status: "live",
    lastSeq: state.lastSeq + 1,
    runs,
    wickets,
    legalBalls,
    strikerId,
    nonStrikerId
  };
}