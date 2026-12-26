import { beforeEach, expect, it, vi } from "vitest";
import { geminiText } from "../src/modules/ai/gemini.js";
import { generateInningsSummary } from "../src/modules/ai/innings-summary.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));

const ai = vi.mocked(geminiText);

const key = {
  matchId: "demo",
  cycleId: 3,
  innings: 1
} as const;

const score = {
  kind: "score",
  runs: 21,
  wickets: 1,
  legalBalls: 15
} as const;

const batting = {
  kind: "top_scorer" as const,
  names: ["Arjun", "Kabir"],
  runs: 10
};

const peak = {
  kind: "highest_scoring_over" as const,
  numbers: [1, 2],
  runs: 9
};

const facts = {
  key,
  highlights: [score, batting, peak]
} as const;

const valid = {
  score: "Final score 21/1 from 15 legal balls.",
  batting: "Arjun and Kabir led the batting with 10 runs each.",
  over: "Overs 1 and 2 were the most productive with 9 runs each."
};

beforeEach(() => {
  ai.mockReset();
});

it("accepts three verified sentences and preserves the innings key", async () => {
  ai.mockResolvedValue(JSON.stringify(valid));

  expect(await generateInningsSummary(facts)).toEqual({
    key,
    source: "gemini",
    highlights: [
      valid.score,
      valid.batting,
      valid.over
    ]
  });

  expect(ai).toHaveBeenCalledTimes(1);
});

it.each([
  "invalid JSON",
  JSON.stringify({
    ...valid,
    score: "Final score 999/1."
  }),
  JSON.stringify({
    ...valid,
    batting: "Someone else scored 10."
  }),
  JSON.stringify({
    ...valid,
    extra: "Another highlight."
  }),
  JSON.stringify({
    score: valid.score,
    batting: valid.batting
  })
])(
  "replaces an invalid summary with verified facts %#",
  async text => {
    ai.mockResolvedValue(text);

    const result = await generateInningsSummary(facts);

    expect(result.source).toBe("fallback");

    expect(result.highlights).toEqual([
      "The innings ended at 21/1 after 2.3 overs.",
      "Arjun and Kabir shared the lead with 10 runs each.",
      valid.over
    ]);
  }
);

it("handles a chase won on a wide during quota exhaustion", async () => {
  ai.mockRejectedValue(
    Object.assign(new Error("Quota"), {
      status: 429
    })
  );

  const result = await generateInningsSummary({
    key: {
      ...key,
      innings: 2
    },
    highlights: [
      {
        kind: "score",
        runs: 1,
        wickets: 0,
        legalBalls: 0
      },
      {
        kind: "extras",
        runs: 1
      },
      {
        kind: "highest_scoring_over",
        numbers: [1],
        runs: 1
      }
    ]
  });

  expect(result.source).toBe("fallback");

  expect(result.highlights).toEqual([
    "The innings ended at 1/0 after 0.0 overs.",
    "Extras contributed 1 run.",
    "Over 1 was the most productive with 1 run."
  ]);
});

it("uses Gemini 3.1 once per minute after quota and no Groq", async () => {
  vi.stubEnv("GROQ_API_KEY", "");
  vi.useFakeTimers();

  try {
    vi.advanceTimersByTime(61000);

    const quota = Object.assign(
      new Error("Quota"),
      { status: 429 }
    );

    ai.mockRejectedValue(quota)
      .mockRejectedValueOnce(quota)
      .mockResolvedValueOnce(
        JSON.stringify(valid)
      );

    expect(
      (await generateInningsSummary(facts)).source
    ).toBe("gemini");

    expect(ai).toHaveBeenLastCalledWith(
      expect.any(String),
      3500,
      expect.objectContaining({
        model: "gemini-3.1-flash-lite"
      })
    );

    expect(
      (await generateInningsSummary(facts)).source
    ).toBe("fallback");
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  }
});