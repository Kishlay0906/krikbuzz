import type { CricketState, Delivery } from "./cricket.types.js";

export function applyBall(state: CricketState, ball: Delivery): CricketState {
  if (state.status === "completed") {
    throw new Error("Cannot score a completed match");
  }

  if (ball.extraType !== "none" || ball.wicket) {
    throw new Error("Unsupported delivery outcome");
  }

  return {
    ...state,
    status: "live",
    lastSeq: state.lastSeq + 1,
    runs: state.runs + ball.batRuns,
    legalBalls: state.legalBalls + 1
  };
}