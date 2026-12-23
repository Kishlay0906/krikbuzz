import { describe, expect, it } from "vitest";
import { playDelivery } from "../src/modules/cricket/apply-ball.js";

import type {
  BatRuns,
  CricketState
} from "../src/modules/cricket/cricket.types.js";

import {
  formatRunRate,
  getMatchResult,
  runRate
} from "../src/modules/cricket/scorecard.js";

describe("run rate", () => {
  it("shows a dash before the first legal ball, even after a wide", () => {
    expect(runRate(0, 0)).toBeNull();
    expect(formatRunRate(1, 0)).toBe("—");
  });

  it("shows zero after a legal dot ball", () => {
    expect(formatRunRate(0, 1)).toBe("0.00");
  });

  it("uses 35 legal balls for 5.5 overs", () => {
    expect(runRate(48, 35)).toBeCloseTo(8.228571, 5);
    expect(formatRunRate(48, 35)).toBe("8.23");
  });
});

describe("match result", () => {
  const chase: CricketState = {
    matchId: "demo",
    cycleId: 1,
    lastSeq: 11,
    status: "live",
    oversPerInnings: 1,
    innings: 2,
    target: 10,
    battingSide: "away",
    runs: 8,
    wickets: 2,
    legalBalls: 5,
    strikerId: "a3",
    nonStrikerId: "a4",
    lineups: {
      home: Array.from({ length: 11 }, (_, i) => "h" + (i + 1)),
      away: Array.from({ length: 11 }, (_, i) => "a" + (i + 1))
    }
  };

  function finish(batRuns: BatRuns) {
    const { next } = playDelivery(chase, {
      bowlerId: "h1",
      extraType: "none",
      isLegal: true,
      batRuns,
      extras: 0,
      wicket: false
    });

    return getMatchResult(next);
  }

  it("waits for completion even when scores are level", () => {
    expect(getMatchResult({ ...chase, runs: 9 })).toBeNull();
  });

  it("awards a one-run win to the defending side", () => {
    expect(finish(0)).toEqual({
      type: "win",
      winner: "home",
      by: "runs",
      margin: 1
    });
  });

  it("declares a tie when the final scores are equal", () => {
    expect(finish(1)).toEqual({ type: "tie" });
  });

  it("awards a win by eight wickets at or above the target", () => {
    const win = {
      type: "win",
      winner: "away",
      by: "wickets",
      margin: 8
    };

    expect(finish(2)).toEqual(win);
    expect(finish(4)).toEqual(win);
  });
});