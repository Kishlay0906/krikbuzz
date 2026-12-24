import { beforeEach, expect, it, vi } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { readInningsFacts } from "../src/modules/ai/innings-facts.js";

const match = vi.fn();
const balls = vi.fn();

const db = {
  match: { findUniqueOrThrow: match },
  delivery: { findMany: balls }
} as unknown as PrismaClient;

const key = {
  matchId: "demo",
  cycleId: 3,
  innings: 1
};

const ball = {
  over: 1,
  batRuns: 0,
  extras: 0,
  isLegal: true,
  wicket: false,
  batterId: "a",
  batter: { name: "Arjun" }
};

beforeEach(() => {
  vi.resetAllMocks();

  match.mockResolvedValue({
    cycleId: 3,
    innings: 2,
    status: "live"
  });
});

it("skips unfinished innings and future cycles", async () => {
  expect(
    await readInningsFacts(db, { ...key, innings: 2 })
  ).toBeNull();

  expect(
    await readInningsFacts(db, { ...key, cycleId: 4 })
  ).toBeNull();

  expect(balls).not.toHaveBeenCalled();
});

it("keeps tied batters and counts extras only toward team and over totals", async () => {
  balls.mockResolvedValue([
    { ...ball, extras: 1, isLegal: false },
    { ...ball, batRuns: 4 },
    { ...ball, wicket: true },
    {
      ...ball,
      batterId: "b",
      batter: { name: "Kabir" },
      batRuns: 4
    }
  ]);

  const result = await readInningsFacts(db, key);

  expect(result?.highlights).toEqual([
    {
      kind: "score",
      runs: 9,
      wickets: 1,
      legalBalls: 3
    },
    {
      kind: "top_scorer",
      names: ["Arjun", "Kabir"],
      runs: 4
    },
    {
      kind: "highest_scoring_over",
      numbers: [1],
      runs: 9
    }
  ]);
});

it("uses the original cycle after the demo restarts", async () => {
  match.mockResolvedValue({
    cycleId: 4,
    innings: 1,
    status: "live"
  });

  const previous = {
    ...key,
    innings: 2
  };

  balls.mockResolvedValue([
    { ...ball, extras: 1, isLegal: false }
  ]);

  const result = await readInningsFacts(db, previous);

  expect(balls).toHaveBeenCalledWith(
    expect.objectContaining({ where: previous })
  );

  expect(result?.highlights[1]).toEqual({
    kind: "extras",
    runs: 1
  });
});

it("returns no highlights for missing deliveries", async () => {
  balls.mockResolvedValue([]);

  expect(await readInningsFacts(db, key)).toBeNull();
});