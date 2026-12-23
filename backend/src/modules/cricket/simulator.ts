import type { PrismaClient } from "../../generated/prisma/client.js";
import { generateDelivery } from "./generate-delivery.js";
import { loadMatchState } from "./match-state.js";
import { persistDelivery } from "./persist-delivery.js";

const INTERVAL_MS = 2500;

export async function simulateDemoBall(
  db: PrismaClient
): Promise<boolean> {
  const state = await loadMatchState(db, "demo");

  if (state.status === "completed") {
    console.log("[demo] Match already completed.");
    return false;
  }

  const ball = generateDelivery(state, "demo");

  const { delivery, next } = await persistDelivery(
    db,
    state,
    ball
  );

  console.log(
    `[demo] ${delivery.createdAt.toISOString()} seq=${delivery.seq} ` +
      `innings=${delivery.innings} over=${delivery.over} ` +
      `runs=${ball.batRuns + ball.extras} wicket=${ball.wicket}`
  );

  if (next.status === "completed") {
    console.log("[demo] Match completed.");
    return false;
  }

  return true;
}

export function startSimulator(tick: () => Promise<boolean>) {
  let stopped = false;

  let timer: NodeJS.Timeout | undefined;

  async function run() {
    const started = performance.now();

    try {
      if (!(await tick())) {
        return;
      }
    } catch (error) {
      console.error(
        "[demo] Delivery failed. Retrying next tick.",
        error
      );
    }

    if (stopped) {
      return;
    }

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