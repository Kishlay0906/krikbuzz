import { afterEach, expect, it, vi } from "vitest";

import type {
  PrismaClient
} from "../src/generated/prisma/client.js";

import {
  claimJob
} from "../src/jobs/job-queue.js";

import {
  generateCommentary
} from "../src/modules/ai/commentary.js";

import {
  processNextCommentary,
  startCommentaryWorker
} from "../src/modules/ai/commentary-worker.js";

vi.mock("../src/jobs/job-queue.js", () => ({
  claimJob: vi.fn()
}));

vi.mock("../src/modules/ai/commentary.js", () => ({
  generateCommentary: vi.fn()
}));

const find = vi.fn();

const defer = vi.fn();

const db = {
  $executeRaw: defer,
  delivery: {
    findUniqueOrThrow: find
  }
} as unknown as PrismaClient;

const finish = vi.fn<() => Promise<void>>();

const job = {
  jobKey: "commentary:demo:7",
  payload: {
    matchId: "demo",
    seq: 7
  },
  leaseToken: "test-lease",
  attempts: 1
};

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("skips generation when the queue is empty", async () => {
  vi.mocked(claimJob).mockResolvedValue(null);

  await processNextCommentary(db, finish);

  expect(claimJob).toHaveBeenCalledWith(
    db,
    "commentary"
  );

  expect(generateCommentary).not.toHaveBeenCalled();

  expect(finish).not.toHaveBeenCalled();
});

it.each(["gemini", "groq", "fallback"] as const)(
  "hands off a %s result",
  async source => {
    vi.mocked(claimJob).mockResolvedValue(job);

    find.mockResolvedValue({
      innings: 1,
      over: 2,
      batter: { name: "Arjun" },
      bowler: { name: "Lucas" },
      batRuns: 6,
      extras: 0,
      extraType: "none",
      isLegal: true,
      wicket: false
    });

    const line = "Lucas to Arjun. Six!";

    vi.mocked(generateCommentary).mockResolvedValue({
      line,
      source
    });

    defer.mockResolvedValue(1);

    await processNextCommentary(db, finish);

    if (source === "fallback") {
      expect(defer).toHaveBeenCalledWith(
        expect.anything(),
        30,
        job.jobKey,
        job.leaseToken
      );

      expect(finish).not.toHaveBeenCalled();

      return;
    }

    expect(generateCommentary).toHaveBeenCalledWith(
      expect.objectContaining({
        batter: "Arjun",
        totalRuns: 6
      })
    );

    expect(finish).toHaveBeenCalledExactlyOnceWith(
      job,
      {
        ...job.payload,
        line,
        source
      }
    );
  }
);

it("rejects an invalid sequence before reading the database", async () => {
  vi.mocked(claimJob).mockResolvedValue({
    ...job,
    payload: {
      matchId: "demo",
      seq: 0
    }
  });

  await expect(
    processNextCommentary(db, finish)
  ).rejects.toThrow();

  expect(find).not.toHaveBeenCalled();
  expect(finish).not.toHaveBeenCalled();
});

it("limits concurrent work and waits for outstanding polls on shutdown", async () => {
  vi.useFakeTimers();

  vi.mocked(claimJob).mockImplementation(() =>
    new Promise(resolve =>
      setTimeout(() => resolve(null), 3000)
    )
  );

  const stop = startCommentaryWorker(db, finish);

  await vi.advanceTimersByTimeAsync(2000);

  expect(claimJob).toHaveBeenCalledTimes(3);

  const stopped = vi.fn();

  const closing = stop().then(stopped);

  await vi.advanceTimersByTimeAsync(2499);

  expect(stopped).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);

  await closing;

  expect(claimJob).toHaveBeenCalledTimes(3);

  expect(vi.getTimerCount()).toBe(0);
});