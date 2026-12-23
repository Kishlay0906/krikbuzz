import type { CricketState, Delivery } from "./cricket.types.js";

export function isInningsOver(state: CricketState): boolean {
  return (
    state.wickets >= 10 ||
    state.legalBalls >= state.oversPerInnings * 6 ||
    (state.target !== null && state.runs >= state.target)
  );
}

export function applyBall(state: CricketState, ball: Delivery): CricketState {
  if (state.status === "completed") {
    throw new Error("Cannot score a completed match");
  }

  if (state.wickets >= 10) {
    throw new Error("Batting team is all out");
  }

  if (isInningsOver(state)) {
    throw new Error("Cannot score a finished innings");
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

  const nonStrikerId = swap ? state.strikerId : state.nonStrikerId;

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

  const scored: CricketState = {
    ...state,
    status: "live",
    lastSeq: state.lastSeq + 1,
    runs,
    wickets,
    legalBalls,
    strikerId,
    nonStrikerId
  };

  if (overComplete && !isInningsOver(scored)) {
    return {
      ...scored,
      strikerId: nonStrikerId,
      nonStrikerId: strikerId
    };
  }

  return scored;
}

export function playDelivery(state: CricketState, ball: Delivery) {
  const scored = applyBall(state, ball);

  if (!isInningsOver(scored)) {
    return { scored, next: scored };
  }

  if (scored.innings === 2) {
    const next: CricketState = {
      ...scored,
      status: "completed"
    };

    return { scored, next };
  }

  const battingSide = scored.battingSide === "home" ? "away" : "home";

  const [strikerId, nonStrikerId] = scored.lineups[battingSide];

  if (!strikerId || !nonStrikerId || strikerId === nonStrikerId) {
    throw new Error("Two distinct openers are required");
  }

  const next: CricketState = {
    ...scored,
    innings: 2,
    target: scored.runs + 1,
    battingSide,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    strikerId,
    nonStrikerId
  };

  return { scored, next };
}