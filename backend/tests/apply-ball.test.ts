import { describe, expect, it } from "vitest";
import { applyBall } from "../src/modules/cricket/apply-ball.js";
import type {
  BatRuns,
  CricketState,
  Delivery
} from "../src/modules/cricket/cricket.types.js";

const start: CricketState = {
  matchId: "demo",
  cycleId: 1,
  lastSeq: 0,
  status: "scheduled",
  oversPerInnings: 5,
  innings: 1,
  target: null,
  battingSide: "home",
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  strikerId: "h1",
  nonStrikerId: "h2",
  lineups: {
    home: Array.from({ length: 11 }, (_, i) => "h" + (i + 1)),
    away: Array.from({ length: 11 }, (_, i) => "a" + (i + 1))
  }
};

function delivery(batRuns: BatRuns): Delivery {
  return {
    bowlerId: "a1",
    extraType: "none",
    isLegal: true,
    batRuns,
    extras: 0,
    wicket: false
  };
}

describe("applyBall", () => {
  const outcomes: BatRuns[] = [0, 1, 2, 3, 4, 6];

  it.each(outcomes)("scores %i runs on one legal ball", (runs) => {
    const next = applyBall(start, delivery(runs));

    expect(next).toMatchObject({
      status: "live",
      lastSeq: 1,
      runs,
      wickets: 0,
      legalBalls: 1
    });
  });

  it("takes 49/2 at 5.5 overs to 53/2 at 6.0 without mutating state", () => {
    const state: CricketState = {
      ...start,
      status: "live",
      oversPerInnings: 10,
      lastSeq: 121,
      runs: 49,
      wickets: 2,
      legalBalls: 35,
      strikerId: "h3",
      nonStrikerId: "h4"
    };

    const before = structuredClone(state);
    const next = applyBall(state, delivery(4));

    expect(next).toMatchObject({
      lastSeq: 122,
      runs: 53,
      wickets: 2,
      legalBalls: 36
    });

    expect(state).toEqual(before);
    expect(next).not.toBe(state);
  });

  it("rejects a delivery after the match ends", () => {
    const finished: CricketState = { ...start, status: "completed" };

    expect(() => applyBall(finished, delivery(0))).toThrow("completed match");
  });
});