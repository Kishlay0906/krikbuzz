import { describe, expect, it } from "vitest";
import {
  applyBall,
  playDelivery
} from "../src/modules/cricket/apply-ball.js";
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

describe("wides and no-balls", () => {
  const state: CricketState = {
    ...start,
    status: "live",
    oversPerInnings: 10,
    lastSeq: 120,
    runs: 48,
    wickets: 2,
    legalBalls: 35,
    strikerId: "h3",
    nonStrikerId: "h4"
  };

  const wide: Delivery = {
    bowlerId: "a1",
    extraType: "wide",
    isLegal: false,
    batRuns: 0,
    extras: 1,
    wicket: false
  };

  const noBall: Delivery = {
    bowlerId: "a1",
    extraType: "noBall",
    isLegal: false,
    batRuns: 0,
    extras: 1,
    wicket: false
  };

  it("keeps the over at 5.5 after a wide, then counts a legal four", () => {
    const afterWide = applyBall(state, wide);

    expect(afterWide).toMatchObject({
      runs: 49,
      wickets: 2,
      legalBalls: 35,
      lastSeq: 121
    });

    expect(applyBall(afterWide, delivery(4))).toMatchObject({
      runs: 53,
      wickets: 2,
      legalBalls: 36,
      lastSeq: 122
    });
  });

  it("counts all wide extras exactly once", () => {
    expect(applyBall(state, { ...wide, extras: 5 })).toMatchObject({
      runs: 53,
      legalBalls: 35,
      lastSeq: 121
    });
  });

  it("adds one run for a no-ball with no bat runs", () => {
    expect(applyBall(state, noBall)).toMatchObject({
      runs: 49,
      legalBalls: 35,
      lastSeq: 121
    });
  });

  it("adds seven for a six off a no-ball", () => {
    expect(applyBall(state, { ...noBall, batRuns: 6 })).toMatchObject({
      runs: 55,
      wickets: 2,
      legalBalls: 35,
      lastSeq: 121
    });
  });
});

describe("strike rotation within an over", () => {
  const base = { bowlerId: "a1", batRuns: 0, wicket: false } as const;

  const wide = {
    ...base,
    extraType: "wide",
    isLegal: false,
    extras: 1
  } as const;

  const noBall = { ...wide, extraType: "noBall" } as const;

  const bye = {
    ...base,
    extraType: "bye",
    isLegal: true,
    extras: 1
  } as const;

  const cases: [string, Delivery, number, string][] = [
    ["dot", delivery(0), 0, "h1"],
    ["single", delivery(1), 1, "h2"],
    ["double", delivery(2), 2, "h1"],
    ["triple", delivery(3), 3, "h2"],
    ["four", delivery(4), 4, "h1"],
    ["six", delivery(6), 6, "h1"],
    ["wide", wide, 1, "h1"],
    ["wide plus one run", { ...wide, extras: 2 }, 2, "h2"],
    ["no-ball", noBall, 1, "h1"],
    ["no-ball plus single", { ...noBall, batRuns: 1 }, 2, "h2"],
    ["one bye", bye, 1, "h2"],
    ["two leg byes", { ...bye, extraType: "legBye", extras: 2 }, 2, "h1"]
  ];

  it.each(cases)("%s", (_, ball, runs, strikerId) => {
    expect(applyBall(start, ball)).toMatchObject({
      runs,
      strikerId,
      nonStrikerId: strikerId === "h1" ? "h2" : "h1",
      legalBalls: ball.isLegal ? 1 : 0
    });
  });

  it("returns the original batter to strike after two singles", () => {
    const first = applyBall(start, delivery(1));
    const second = applyBall(first, delivery(1));

    expect(first.strikerId).toBe("h2");
    expect(second.strikerId).toBe("h1");
    expect(second.nonStrikerId).toBe("h2");
  });
});

describe("wicket handling", () => {
  const wicket: Delivery = {
    bowlerId: "a1",
    extraType: "none",
    isLegal: true,
    batRuns: 0,
    extras: 0,
    wicket: true
  };

  it("replaces the striker and counts a legal delivery", () => {
    expect(applyBall(start, wicket)).toMatchObject({
      runs: 0,
      wickets: 1,
      legalBalls: 1,
      lastSeq: 1,
      strikerId: "h3",
      nonStrikerId: "h2"
    });
  });

  it("keeps the original striker safe after a single", () => {
    const first = applyBall(start, delivery(1));

    expect(applyBall(first, wicket)).toMatchObject({
      runs: 1,
      wickets: 1,
      strikerId: "h3",
      nonStrikerId: "h1"
    });
  });

  it("brings in the fourth batter after two wickets", () => {
    const first = applyBall(start, wicket);
    const second = applyBall(first, wicket);

    expect(second.wickets).toBe(2);
    expect(second.strikerId).toBe("h4");
    expect(first.strikerId).toBe("h3");
  });

  it("uses the away lineup when the away team bats", () => {
    const away: CricketState = {
      ...start,
      battingSide: "away",
      strikerId: "a1",
      nonStrikerId: "a2"
    };

    const next = applyBall(away, { ...wicket, bowlerId: "h1" });

    expect(next.strikerId).toBe("a3");
  });

  it("stops at ten wickets without selecting a twelfth batter", () => {
    const lastPair: CricketState = {
      ...start,
      status: "live",
      wickets: 9,
      lastSeq: 15,
      legalBalls: 15,
      strikerId: "h11",
      nonStrikerId: "h2"
    };

    const allOut = applyBall(lastPair, wicket);

    expect(allOut).toMatchObject({
      wickets: 10,
      legalBalls: 16,
      lastSeq: 16,
      strikerId: null,
      nonStrikerId: "h2"
    });

    expect(() => applyBall(allOut, delivery(1))).toThrow("all out");
  });

  it("rejects a missing batter before the tenth wicket", () => {
    const lineups = { ...start.lineups, home: ["h1", "h2"] };

    expect(() => applyBall({ ...start, lineups }, wicket)).toThrow(
      "Missing next batter"
    );
  });
});

describe("over completion", () => {
  const five: CricketState = {
    ...start,
    status: "live",
    legalBalls: 5,
    lastSeq: 5
  };

  const wide = {
    bowlerId: "a1",
    extraType: "wide",
    isLegal: false,
    batRuns: 0,
    extras: 1,
    wicket: false
  } as const;

  const wicket: Delivery = {
    bowlerId: "a1",
    extraType: "none",
    isLegal: true,
    batRuns: 0,
    extras: 0,
    wicket: true
  };

  it("changes ends after a sixth-ball dot", () => {
    expect(applyBall(five, delivery(0))).toMatchObject({
      legalBalls: 6,
      strikerId: "h2",
      nonStrikerId: "h1"
    });
  });

  it("keeps the same striker after a sixth-ball single", () => {
    expect(applyBall(five, delivery(1))).toMatchObject({
      runs: 1,
      legalBalls: 6,
      strikerId: "h1",
      nonStrikerId: "h2"
    });
  });

  it("waits for a legal ball after a wide and a no-ball", () => {
    const first = applyBall(five, wide);

    const second = applyBall(first, {
      ...wide,
      extraType: "noBall"
    });

    expect(first).toMatchObject({
      legalBalls: 5,
      strikerId: "h1"
    });

    expect(second).toMatchObject({
      legalBalls: 5,
      strikerId: "h1"
    });

    expect(applyBall(second, delivery(4))).toMatchObject({
      runs: 6,
      legalBalls: 6,
      lastSeq: 8,
      strikerId: "h2"
    });
  });

  it("does not end the same over twice on a wide", () => {
    const next = applyBall(five, delivery(0));

    expect(applyBall(next, { ...wide, bowlerId: "a2" })).toMatchObject({
      legalBalls: 6,
      lastSeq: 7,
      strikerId: "h2",
      nonStrikerId: "h1"
    });
  });

  it("brings in the new batter before changing ends", () => {
    expect(applyBall(five, wicket)).toMatchObject({
      wickets: 1,
      legalBalls: 6,
      strikerId: "h2",
      nonStrikerId: "h3"
    });
  });

  it("does not swap the surviving batter into the vacant slot", () => {
    const lastPair: CricketState = {
      ...five,
      legalBalls: 17,
      lastSeq: 17,
      wickets: 9,
      strikerId: "h11"
    };

    expect(applyBall(lastPair, wicket)).toMatchObject({
      wickets: 10,
      legalBalls: 18,
      strikerId: null,
      nonStrikerId: "h2"
    });
  });
});

describe("innings transitions", () => {
  const finalBall: CricketState = {
    ...start,
    status: "live",
    runs: 48,
    wickets: 2,
    legalBalls: 29,
    lastSeq: 32,
    strikerId: "h3",
    nonStrikerId: "h4"
  };

  const wide: Delivery = {
    bowlerId: "a1",
    extraType: "wide",
    isLegal: false,
    batRuns: 0,
    extras: 1,
    wicket: false
  };

  it("counts the last four before setting the target", () => {
    const { scored, next } = playDelivery(finalBall, delivery(4));

    expect(scored).toMatchObject({
      innings: 1,
      runs: 52,
      wickets: 2,
      legalBalls: 30,
      lastSeq: 33
    });

    expect(next).toMatchObject({
      innings: 2,
      target: 53,
      battingSide: "away",
      strikerId: "a1",
      nonStrikerId: "a2",
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      lastSeq: 33,
      status: "live"
    });
  });

  it("keeps the first innings open after a wide at 4.5", () => {
    expect(playDelivery(finalBall, wide).next).toMatchObject({
      innings: 1,
      runs: 49,
      legalBalls: 29,
      lastSeq: 33,
      target: null
    });
  });

  it("starts the chase after an early tenth wicket", () => {
    const lastPair: CricketState = {
      ...finalBall,
      wickets: 9,
      legalBalls: 20,
      strikerId: "h11"
    };

    const { scored, next } = playDelivery(lastPair, {
      bowlerId: "a1",
      extraType: "none",
      isLegal: true,
      batRuns: 0,
      extras: 0,
      wicket: true
    });

    expect(scored.wickets).toBe(10);

    expect(next).toMatchObject({
      innings: 2,
      target: 49,
      wickets: 0
    });
  });

  it("ends a chase on a winning wide and rejects another ball", () => {
    const chase = playDelivery(finalBall, delivery(4)).next;

    const tied = {
      ...chase,
      runs: 52,
      legalBalls: 24,
      lastSeq: 57
    };

    const { next } = playDelivery(tied, {
      ...wide,
      bowlerId: "h1"
    });

    expect(next).toMatchObject({
      status: "completed",
      innings: 2,
      runs: 53,
      legalBalls: 24,
      lastSeq: 58
    });

    expect(() => playDelivery(next, delivery(0))).toThrow(
      "completed match"
    );
  });

  it("ends the second innings when the overs run out", () => {
    const chase = playDelivery(finalBall, delivery(4)).next;

    const last = {
      ...chase,
      runs: 50,
      legalBalls: 29,
      lastSeq: 62
    };

    const { next } = playDelivery(last, {
      ...delivery(0),
      bowlerId: "h1"
    });

    expect(next).toMatchObject({
      status: "completed",
      innings: 2,
      runs: 50
    });
  });
});