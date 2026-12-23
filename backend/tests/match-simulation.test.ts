import { generateDelivery } from "../src/modules/cricket/generate-delivery.js";
import { describe, expect, it } from "vitest";
import { playDelivery } from "../src/modules/cricket/apply-ball.js";
import type {
  BatRuns,
  CricketState,
  Delivery
} from "../src/modules/cricket/cricket.types.js";
import { getMatchResult } from "../src/modules/cricket/scorecard.js";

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

type Outcome = BatRuns | "wide" | "W";

function makeBall(bowlerId: string, outcome: Outcome): Delivery {
  const dot = {
    bowlerId,
    extraType: "none",
    isLegal: true,
    batRuns: 0,
    extras: 0,
    wicket: false
  } as const;

  if (outcome === "wide") {
    return {
      ...dot,
      extraType: "wide",
      isLegal: false,
      extras: 1
    };
  }

  if (outcome === "W") {
    return { ...dot, wicket: true };
  }

  return { ...dot, batRuns: outcome };
}

function play(
  initial: CricketState,
  ...outcomes: Outcome[]
): CricketState {
  let state = initial;

  for (const outcome of outcomes) {
    const side = state.battingSide === "home" ? "a" : "h";

    const bowlerId =
      side + (Math.floor(state.legalBalls / 6) + 1);

    const { scored, next } = playDelivery(
      state,
      makeBall(bowlerId, outcome)
    );

    expect(scored.lastSeq).toBe(state.lastSeq + 1);
    expect(next.lastSeq).toBe(scored.lastSeq);

    state = next;
  }

  return state;
}

function startChase(): CricketState {
  let state = play(start, "wide");

  for (let over = 0; over < 5; over++) {
    state = play(state, 1, 2, 0, "W", 1, 4);
  }

  expect(state).toMatchObject({
    innings: 2,
    battingSide: "away",
    target: 42,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    lastSeq: 31,
    status: "live"
  });

  return state;
}

describe("complete match simulation", () => {
  it("finishes both five-over innings with a one-run home win", () => {
    let state = startChase();

    for (let over = 0; over < 5; over++) {
      state = play(state, 1, 2, 0, 0, 1, 4);
    }

    expect(state).toMatchObject({
      runs: 40,
      legalBalls: 30,
      lastSeq: 61,
      status: "completed"
    });

    expect(getMatchResult(state)).toEqual({
      type: "win",
      winner: "home",
      by: "runs",
      margin: 1
    });
  });

  it("finishes an early chase and rejects any extra delivery", () => {
    const state = play(startChase(), "W", 6, 6, 6, 6, 6, 6, 6);

    expect(state).toMatchObject({
      runs: 42,
      wickets: 1,
      legalBalls: 8,
      lastSeq: 39,
      status: "completed"
    });

    expect(getMatchResult(state)).toEqual({
      type: "win",
      winner: "away",
      by: "wickets",
      margin: 9
    });

    expect(() => play(state, 0)).toThrow("completed match");
  });
});

describe("seeded delivery generation", () => {
  it("repeats the same delivery when a simulation retries", () => {
    const ball = generateDelivery(start, "match-1");

    expect(ball).toMatchObject({
      bowlerId: "a7",
      extraType: "wide",
      isLegal: false,
      extras: 1
    });

    expect(generateDelivery({ ...start }, "match-1")).toEqual(ball);
  });

  it("keeps the bowler after a wide and changes after six legal balls", () => {
    let state: CricketState = start;

    for (let i = 0; i < 7; i++) {
      const ball = generateDelivery(state, "match-1");

      expect(ball.bowlerId).toBe("a7");

      state = playDelivery(state, ball).next;
    }

    expect(state).toMatchObject({
      lastSeq: 7,
      legalBalls: 6,
      wickets: 1
    });

    expect(generateDelivery(state, "match-1").bowlerId).toBe("a8");
  });

  it("plays a complete seeded match and stops", () => {
    let state: CricketState = start;

    for (
      let i = 0;
      i < 100 && state.status !== "completed";
      i++
    ) {
      const ball = generateDelivery(state, "demo");

      const fielding =
        state.battingSide === "home" ? "away" : "home";

      expect(state.lineups[fielding]).toContain(ball.bowlerId);

      const { scored, next } = playDelivery(state, ball);

      expect(scored.lastSeq).toBe(state.lastSeq + 1);

      expect(scored.legalBalls).toBe(
        state.legalBalls + Number(ball.isLegal)
      );

      state = next;
    }

    expect(state).toMatchObject({
      innings: 2,
      status: "completed"
    });

    expect(getMatchResult(state)).not.toBeNull();

    expect(() => generateDelivery(state, "demo")).toThrow(
      "innings ends"
    );
  });
});