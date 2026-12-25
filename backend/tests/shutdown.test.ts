import { once } from "node:events";
import { expect, it, vi } from "vitest";
import { WebSocket } from "ws";

const disconnect = vi.fn();
const stopWorker = vi.fn();

vi.mock("../src/config/env.js", () => ({
  env: {
    PORT: 0,
    NODE_ENV: "development"
  }
}));

vi.mock("../src/app.js", async () => {
  const { default: express } = await import("express");

  return {
    app: express(),
    getDatabase: () => ({
      match: {
        findUnique: async () => ({ id: "demo" }),
        findUniqueOrThrow: async () => ({ lastSeq: 0 }),
        findMany: async () => []
      },
      $disconnect: disconnect
    })
  };
});

vi.mock("../src/modules/cricket/simulator.js", () => ({
  startSimulator: () => async () => {}
}));

vi.mock("../src/modules/predictions/settlement.js", () => ({
  startScoringWorker: () => async () => {}
}));

vi.mock("../src/modules/ai/innings-summary-worker.js", () => ({
  startSummaryWorker: () => async () => {}
}));

vi.mock("../src/modules/ai/commentary-worker.js", () => ({
  startCommentaryWorker: () => stopWorker
}));

it("closes the socket and waits for a busy worker before disconnecting", async () => {
  let release!: () => void;

  const job = new Promise<void>(resolve => {
    release = resolve;
  });

  stopWorker.mockReturnValue(job);

  const { server, shutdown } = await import("../src/server.js");

  if (!server.listening) {
  await vi.waitFor(
    () => {
      expect(server.listening).toBe(true);
    },
    {
      timeout: 3000,
      interval: 50
    }
  );
}

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Missing port");
  }

  const ws = new WebSocket(
    `ws://127.0.0.1:${address.port}/ws?matchId=demo&since=0`
  );

  try {
    await once(ws, "open");

    const closed = once(ws, "close");

    const done = shutdown();

    expect(shutdown()).toBe(done);

    expect((await closed)[0]).toBe(1001);

    expect(server.listening).toBe(false);

    expect(stopWorker).toHaveBeenCalledTimes(1);

    expect(disconnect).not.toHaveBeenCalled();

    release();

    await done;

    expect(disconnect).toHaveBeenCalledTimes(1);
  } finally {
    release();

    ws.terminate();

    await shutdown();
  }
});