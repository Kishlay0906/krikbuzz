import { afterEach, expect, it, vi } from "vitest";

import type {
  CommentaryFacts
} from "../src/modules/ai/commentary-facts.js";

import {
  generateCommentary,
  generateCommentaryDraft
} from "../src/modules/ai/commentary.js";

vi.mock("../src/config/env.js", () => ({
  env: {
    GEMINI_API_KEY: "test-only"
  }
}));

const facts: CommentaryFacts = {
  innings: 1,
  over: 2,
  batter: "Arjun Mehta",
  bowler: "Lucas Hayes",
  batRuns: 4,
  extras: 1,
  extraType: "noBall",
  totalRuns: 5,
  isLegal: false,
  wicket: false
};

afterEach(() => {
  vi.restoreAllMocks();
});

function reply(text: string) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      status: "completed",
      steps: [
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text
            }
          ]
        }
      ]
    })
  );
}

it("sends the delivery facts and returns one trimmed line", async () => {
  const line =
    "Arjun Mehta faces Lucas Hayes. No-ball! 4 off the bat, 5 in total.";

  const send = reply(
    JSON.stringify({
      line: `  ${line}  `
    })
  );

  await expect(
    generateCommentary(facts)
  ).resolves.toEqual({
    line,
    source: "gemini"
  });

  expect(send).toHaveBeenCalledTimes(1);

  const body = JSON.parse(
    String(send.mock.calls[0]?.[1]?.body)
  );

  expect(JSON.parse(body.input).facts).toEqual(facts);

  expect(body.response_format.mime_type).toBe(
    "application/json"
  );
});

it.each([
  "bad JSON",
  "{}",
  JSON.stringify({ line: "   " }),
  JSON.stringify({ line: "First\nSecond" }),
  JSON.stringify({ line: "x".repeat(161) }),
  JSON.stringify({ line: "Four!", extra: true })
])("rejects invalid draft %#", async text => {
  reply(text);

  await expect(
    generateCommentaryDraft(facts)
  ).rejects.toThrow();
});

it("passes timeouts to the caller", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("Timeout")
  );

  await expect(
    generateCommentaryDraft(facts)
  ).rejects.toThrow("Timeout");
});
it.each([
  "Arjun Mehta reaches his century!",
  "Lucas Hayes to Arjun Mehta. No-ball! 5 off the bat, 5 in total.",
  "Lucas Hayes to Arjun Mehta. Wicket!",
  "Lucas Hayes to Arjun Mehta. No-ball! 4 off the bat, 5 in total. A cover drive!"
])("replaces unsupported commentary %#", async line => {
  reply(JSON.stringify({ line }));

  await expect(
    generateCommentary(facts)
  ).resolves.toEqual({
    line: "Lucas Hayes to Arjun Mehta. No-ball! 4 off the bat, 5 in total.",
    source: "fallback"
  });
});

it.each([
  ["none", 0, 0, false, "Dot ball."],
  ["none", 0, 0, true, "Wicket!"],
  ["none", 1, 0, false, "1 run off the bat."],
  ["none", 4, 0, false, "Four!"],
  ["none", 6, 0, false, "Six!"],
  ["wide", 0, 2, false, "2 wides added."],
  ["bye", 0, 1, false, "1 bye added."],
  ["legBye", 0, 2, false, "2 leg byes added."],
  [
    "noBall",
    0,
    1,
    false,
    "No-ball! 0 off the bat, 1 in total."
  ]
] as const)(
  "handles a timeout for delivery %#",
  async (extraType, batRuns, extras, wicket, end) => {
    vi.spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Timeout"));

    const result = await generateCommentary({
      ...facts,
      extraType,
      batRuns,
      extras,
      wicket,
      isLegal: extraType !== "wide" && extraType !== "noBall",
      totalRuns: batRuns + extras
    });

    expect(result).toEqual({
      line: `Lucas Hayes to Arjun Mehta. ${end}`,
      source: "fallback"
    });
  }
);