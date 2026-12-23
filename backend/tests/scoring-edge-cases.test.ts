import { describe, expect, it } from "vitest";
import { playDelivery } from "../src/modules/cricket/apply-ball.js";
import type { CricketState } from "../src/modules/cricket/cricket.types.js";
import { formatRunRate } from "../src/modules/cricket/scorecard.js";

const atFiveFive: CricketState = {
  matchId: "edge-case",
  cycleId: 1,
  lastSeq: 120,
  status: "live",
  oversPerInnings: 10,
  innings: 1,
  target: null,
  battingSide: "home",
  runs: 48,
  wickets: 2,
  legalBalls: 35,
  strikerId: "h3",
  nonStrikerId: "h4",
  lineups: {
    home: Array.from({ length: 11 }, (_, i) => "h" + (i + 1)),
    away: Array.from({ length: 11 }, (_, i) => "a" + (i + 1))
  }
};

const dot = {
  bowlerId: "a1",
  extraType: "none",
  isLegal: true,
  batRuns: 0,
  extras: 0,
  wicket: false
} as const;

describe("scoring across an over boundary", () => {
  it("counts a wide and a four as two events but one legal ball", () => {
    const wide = playDelivery(atFiveFive, {
      ...dot,
      extraType: "wide",
      isLegal: false,
      extras: 1
    }).next;

    expect(wide).toMatchObject({
      runs: 49,
      wickets: 2,
      legalBalls: 35,
      lastSeq: 121,
      strikerId: "h3"
    });

    expect(formatRunRate(wide.runs, wide.legalBalls)).toBe("8.40");

    const four = playDelivery(wide, {
      ...dot,
      batRuns: 4
    }).next;

    expect(four).toMatchObject({
      runs: 53,
      wickets: 2,
      legalBalls: 36,
      lastSeq: 122,
      strikerId: "h4"
    });

    expect(formatRunRate(four.runs, four.legalBalls)).toBe("8.83");
  });

  it("handles a no-ball single followed by a legal single", () => {
    const first = playDelivery(atFiveFive, {
      ...dot,
      extraType: "noBall",
      isLegal: false,
      batRuns: 1,
      extras: 1
    }).next;

    expect(first).toMatchObject({
      runs: 50,
      legalBalls: 35,
      lastSeq: 121,
      strikerId: "h4"
    });

    const second = playDelivery(first, {
      ...dot,
      batRuns: 1
    }).next;

    expect(second).toMatchObject({
      runs: 51,
      legalBalls: 36,
      lastSeq: 122,
      strikerId: "h4",
      nonStrikerId: "h3"
    });
  });

  it("keeps the incoming batter at the correct end after a sixth-ball wicket", () => {
    const wicket = playDelivery(atFiveFive, {
      ...dot,
      wicket: true
    }).next;

    expect(wicket).toMatchObject({
      runs: 48,
      wickets: 3,
      legalBalls: 36,
      lastSeq: 121,
      strikerId: "h4",
      nonStrikerId: "h5"
    });

    const single = playDelivery(wicket, {
      ...dot,
      bowlerId: "a2",
      batRuns: 1
    }).next;

    expect(single).toMatchObject({
      runs: 49,
      wickets: 3,
      legalBalls: 37,
      lastSeq: 122,
      strikerId: "h5",
      nonStrikerId: "h4"
    });
  });
});