import { AppError } from "../../utils/app-error.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { generateDelivery } from "./generate-delivery.js";
import { loadMatchState } from "./match-state.js";
import { persistDelivery } from "./persist-delivery.js";
import { restartDemo } from "./restart-demo.js";

const INTERVAL_MS = 2500;

export async function simulateMatchBall(
  db: PrismaClient,
  matchId: string
) {
  let state = await loadMatchState(db, matchId);

  if (state.status === "completed") {
    if (matchId !== "demo") {
      throw new AppError(
        409,
        "MATCH_COMPLETED",
        "Match already completed"
      );
    }

    state = await restartDemo(db, state);

    console.log(`[demo] Starting cycle ${state.cycleId}`);
  }

  const ball = generateDelivery(state, matchId);

  const { delivery, next } = await persistDelivery(
    db,
    state,
    ball
  );

  console.log(
    `[${matchId}] ${delivery.createdAt.toISOString()} cycle=${delivery.cycleId} ` +
      `seq=${delivery.seq} innings=${delivery.innings} over=${delivery.over} ` +
      `runs=${ball.batRuns + ball.extras} wicket=${ball.wicket}`
  );

  if (next.status === "completed") {
    console.log(
      `[${matchId}] Cycle ${next.cycleId} completed.`
    );
  }

  return delivery;
}

export async function simulateDemoBall(
  db: PrismaClient
): Promise<boolean> {
  await simulateMatchBall(db, "demo");

  return true;
}

export function startSimulator(
  tick: () => Promise<boolean>
) {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;

  async function run() {
    const started = performance.now();

    try {
      if (!(await tick())) return;
    } catch (error) {
      console.error(
        "[demo] Delivery failed. Retrying next tick.",
        error
      );
    }

    if (stopped) return;

    const elapsed = performance.now() - started;

    timer = setTimeout(() => {
      pending = run();
    }, Math.max(0, INTERVAL_MS - elapsed));
  }

  let pending = run();

  return async () => {
    stopped = true;
    clearTimeout(timer);
    await pending;
  };
}