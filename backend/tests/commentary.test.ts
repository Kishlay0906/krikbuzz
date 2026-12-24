import { afterEach, expect, it, vi } from "vitest";

import type {
  CommentaryFacts
} from "../src/modules/ai/commentary-facts.js";

import {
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
    "No-ball from Lucas Hayes! Arjun Mehta scores 4, making 5 in total.";

  const send = reply(
    JSON.stringify({
      line: `  ${line}  `
    })
  );

  await expect(
    generateCommentaryDraft(facts)
  ).resolves.toBe(line);

  expect(send).toHaveBeenCalledTimes(1);

  const body = JSON.parse(
    String(send.mock.calls[0]?.[1]?.body)
  );

  expect(JSON.parse(body.input)).toEqual(facts);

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