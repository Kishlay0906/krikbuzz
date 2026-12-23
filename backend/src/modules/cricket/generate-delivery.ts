import { createHash } from "node:crypto";
import { isInningsOver } from "./apply-ball.js";
import type { CricketState, Delivery } from "./cricket.types.js";

export function generateDelivery(
  state: CricketState,
  seed: string
): Delivery {
  if (state.status === "completed" || isInningsOver(state)) {
    throw new Error("Cannot bowl after the innings ends");
  }

  const fieldingSide =
    state.battingSide === "home" ? "away" : "home";

  const overIndex = Math.floor(state.legalBalls / 6);

  const bowlerId = state.lineups[fieldingSide][6 + (overIndex % 5)];

  if (!bowlerId) {
    throw new Error("Missing bowler in fielding lineup");
  }

  const key = JSON.stringify([
    seed,
    state.matchId,
    state.cycleId,
    state.lastSeq + 1
  ]);

  const value = createHash("sha256")
    .update(key)
    .digest()
    .readUInt32BE(0);

  const roll = Math.floor((value / 2 ** 32) * 100);

  const dot = {
    bowlerId,
    extraType: "none",
    isLegal: true,
    batRuns: 0,
    extras: 0,
    wicket: false
  } as const;

  if (roll < 25) return dot;

  if (roll < 55) return { ...dot, batRuns: 1 };

  if (roll < 66) return { ...dot, batRuns: 2 };

  if (roll < 68) return { ...dot, batRuns: 3 };

  if (roll < 80) return { ...dot, batRuns: 4 };

  if (roll < 86) return { ...dot, batRuns: 6 };

  if (roll < 91) return { ...dot, wicket: true };

  if (roll < 95) {
    return {
      ...dot,
      extraType: "wide",
      isLegal: false,
      extras: 1
    };
  }

  if (roll < 98) {
    return {
      ...dot,
      extraType: "noBall",
      isLegal: false,
      extras: 1
    };
  }

  if (roll === 98) {
    return {
      ...dot,
      extraType: "bye",
      extras: 1
    };
  }

  return {
    ...dot,
    extraType: "legBye",
    extras: 1
  };
}