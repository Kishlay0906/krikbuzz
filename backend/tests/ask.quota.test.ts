import { afterEach, expect, it, vi } from "vitest";
import { classifyQuestion } from "../src/modules/ask/ask.classifier.js";

vi.mock("../src/config/env.js", () => ({
  env: {
    GEMINI_API_KEY: "test-only"
  }
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("uses local intents during a 429 and resumes Gemini after Retry-After", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });

  const start = Date.now();

  const send = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: { "Retry-After": "10" }
      })
    )
    .mockResolvedValueOnce(
      Response.json({
        status: "completed",
        steps: [
          {
            type: "model_output",
            content: [
              {
                type: "text",
                text: '{"intent":"overs","scope":"first"}'
              }
            ]
          }
        ]
      })
    )
    .mockRejectedValue(new Error("Unexpected request"));

  expect(
    await classifyQuestion("Who is the top scorer?")
  ).toEqual({
    intent: "top_scorer",
    scope: "match"
  });

  vi.setSystemTime(start + 9999);

  expect(await classifyQuestion("Score?")).toEqual({
    intent: "score",
    scope: "current"
  });

  await expect(
    classifyQuestion("Who is the top scorer for India?")
  ).rejects.toMatchObject({
    status: 429
  });

  expect(send).toHaveBeenCalledTimes(1);

  vi.setSystemTime(start + 10000);

  expect(
    await classifyQuestion("Overs in the first innings?")
  ).toEqual({
    intent: "overs",
    scope: "first"
  });

  expect(send).toHaveBeenCalledTimes(2);
});