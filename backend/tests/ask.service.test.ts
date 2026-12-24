import { beforeEach, expect, it, vi } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { geminiText } from "../src/modules/ai/gemini.js";
import { askMatch } from "../src/modules/ask/ask.service.js";
import { readAskStats } from "../src/modules/ask/ask.stats.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));

vi.mock("../src/modules/ask/ask.stats.js", () => ({
  readAskStats: vi.fn()
}));

const findUnique = vi.fn();

const db = {
  match: { findUnique }
} as unknown as PrismaClient;

const ai = vi.mocked(geminiText);
const stats = vi.mocked(readAskStats);

const ask = (question: string) => askMatch(db, "demo", question);

beforeEach(() => {
  vi.resetAllMocks();
  findUnique.mockResolvedValue({ id: "demo" });
});

it("uses the recorded score even when the question suggests another number", async () => {
  const query = {
    intent: "top_scorer",
    scope: "match"
  } as const;

  ai.mockResolvedValue(JSON.stringify(query));

  stats.mockResolvedValue({
    ...query,
    names: ["Arjun"],
    value: 42
  });

  expect(await ask("Is the top scorer on 999 runs?")).toEqual({
    ok: true,
    answer: "Arjun leads in the match with 42 runs."
  });

  expect(stats).toHaveBeenCalledWith(db, "demo", query);
  expect(ai).toHaveBeenCalledTimes(1);
});

it("preserves a recorded zero", async () => {
  const query = {
    intent: "sixes",
    scope: "current"
  } as const;

  ai.mockResolvedValue(JSON.stringify(query));

  stats.mockResolvedValue({
    ...query,
    value: 0
  });

  expect(await ask("How many sixes this innings?")).toEqual({
    ok: true,
    answer: "There have been 0 sixes in this innings."
  });
});

it("does not guess a missing statistic", async () => {
  ai.mockResolvedValue('{"intent":"score","scope":"second"}');

  stats.mockResolvedValue(null);

  expect(await ask("Second innings score?")).toEqual({
    ok: true,
    answer: "That statistic is currently unavailable."
  });
});

it("refuses unsupported questions without loading the scorecard", async () => {
  ai.mockResolvedValue('{"intent":"unsupported","scope":"match"}');

  expect(await ask("Who will win tomorrow?")).toEqual({
    ok: true,
    answer: "I can't answer that from the recorded match data."
  });

  expect(stats).not.toHaveBeenCalled();
});

it("rejects an invented answer from Gemini", async () => {
  ai.mockResolvedValue(
    '{"intent":"score","scope":"current","answer":"999"}'
  );

  expect(await ask("Score?")).toEqual({
    ok: false,
    code: "ASK_UNAVAILABLE"
  });

  expect(stats).not.toHaveBeenCalled();
});

it("reports a classifier timeout separately from a refusal", async () => {
  ai.mockRejectedValue(new Error("Timeout"));

  expect(await ask("Score?")).toEqual({
    ok: false,
    code: "ASK_UNAVAILABLE"
  });

  expect(stats).not.toHaveBeenCalled();
});

it("skips Gemini for a missing match", async () => {
  findUnique.mockResolvedValue(null);

  await expect(ask("Score?")).rejects.toMatchObject({
    statusCode: 404,
    code: "MATCH_NOT_FOUND"
  });

  expect(ai).not.toHaveBeenCalled();
});

it("propagates database failures", async () => {
  ai.mockResolvedValue('{"intent":"score","scope":"current"}');

  stats.mockRejectedValue(new Error("Database offline"));

  await expect(ask("Score?")).rejects.toThrow("Database offline");
});

it("rejects a count from the wrong innings", async () => {
  ai.mockResolvedValue('{"intent":"sixes","scope":"first"}');

  stats.mockResolvedValue({
    intent: "sixes",
    scope: "second",
    value: 3
  });

  await expect(ask("First innings sixes?")).rejects.toThrow(
    /do not match/
  );
});