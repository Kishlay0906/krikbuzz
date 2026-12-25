import { beforeEach, expect, it, vi } from "vitest";

import {
  geminiText
} from "../src/modules/ai/gemini.js";

import {
  classifyQuestion
} from "../src/modules/ask/ask.classifier.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));

const gemini = vi.mocked(geminiText);

beforeEach(() => {
  gemini.mockReset();
});

it.each([
  [
    "Who is the top scorer?",
    "top_scorer",
    "match"
  ],
  [
    "पहली पारी में कितने चौके लगे?",
    "fours",
    "first"
  ],
  [
    "Iss innings mein kitne sixes lage?",
    "sixes",
    "current"
  ],
  [
    "What was the wind speed?",
    "unsupported",
    "match"
  ],
  [
    "How many?",
    "unsupported",
    "match"
  ]
])(
  "validates a simulated classification %#",
  async (question, intent, scope) => {
    const result = {
      intent,
      scope
    };

    gemini.mockResolvedValueOnce(
      JSON.stringify(result)
    );

    await expect(
      classifyQuestion(`  ${question}  `)
    ).resolves.toEqual(result);

    expect(gemini).toHaveBeenCalledWith(
      JSON.stringify({ question }),
      5000,
      expect.objectContaining({
        schema: expect.any(Object)
      })
    );
  }
);

it.each([
  "invalid JSON",
  '{"intent":"weather","scope":"match"}',
  '{"intent":"score","scope":"match"}',
  '{"intent":"score","scope":"current","answer":"999"}'
])("rejects a malformed model reply %#", async reply => {
  gemini.mockResolvedValueOnce(reply);

  await expect(
    classifyQuestion("Score?")
  ).rejects.toThrow("Invalid Gemini classification");
});

it("rejects blank input before calling Gemini", async () => {
  await expect(
    classifyQuestion("  ")
  ).rejects.toThrow();

  expect(gemini).not.toHaveBeenCalled();
});

it("keeps timeouts distinct from unsupported questions", async () => {
  gemini.mockRejectedValueOnce(
    new Error("Timeout")
  );

  await expect(
    classifyQuestion("Score?")
  ).rejects.toThrow("Timeout");
});

it.each([
  "who has scored the highest runs?",
  "Who scored the most runs in this match?",
  "Which batter has made the most runs?"
])("recognizes a match-wide batting leader locally: %s",
  async question => {
    await expect(
      classifyQuestion(question)
    ).resolves.toEqual({
      intent: "top_scorer",
      scope: "match"
    });

    expect(gemini).not.toHaveBeenCalled();
  }
);

it("preserves a first-innings restriction", async () => {
  const result = {
    intent: "top_scorer",
    scope: "first"
  };

  gemini.mockResolvedValueOnce(JSON.stringify(result));

  await expect(
    classifyQuestion(
      "Who scored the most runs in the first innings?"
    )
  ).resolves.toEqual(result);

  expect(gemini).toHaveBeenCalledTimes(1);
});