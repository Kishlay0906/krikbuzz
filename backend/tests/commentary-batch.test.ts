import { expect, it, vi } from "vitest";

import {
  generateCommentaryBatch
} from "../src/modules/ai/commentary.js";

import {
  geminiText
} from "../src/modules/ai/gemini.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));

vi.mock("../src/modules/ai/groq.js", () => ({
  reserveBackgroundCall: () => false
}));

const facts = {
  innings: 1,
  over: 1,
  batter: "Arjun",
  bowler: "Lucas",
  batRuns: 6,
  extras: 0,
  extraType: "none" as const,
  totalRuns: 6,
  isLegal: true,
  wicket: false
};

const balls = [
  {
    seq: 1,
    facts
  },
  {
    seq: 2,
    facts: {
      ...facts,
      batRuns: 0,
      totalRuns: 0,
      wicket: true
    }
  }
];

const six = "Lucas to Arjun. Six!";
const out = "Lucas to Arjun. Wicket!";

it("matches reversed keys in one request", async () => {
  vi.mocked(geminiText).mockResolvedValueOnce(
    JSON.stringify({
      ball_2: out,
      ball_1: six
    })
  );

  expect(
    await generateCommentaryBatch(balls)
  ).toEqual([
    {
      seq: 1,
      line: six,
      source: "gemini"
    },
    {
      seq: 2,
      line: out,
      source: "gemini"
    }
  ]);

  expect(geminiText).toHaveBeenCalledTimes(1);
});

it.each([
  {
    ball_1: six
  },
  {
    ball_1: out,
    ball_2: six
  }
])(
  "rejects incomplete or swapped lines %#",
  async reply => {
    vi.mocked(geminiText).mockResolvedValueOnce(
      JSON.stringify(reply)
    );

    await expect(
      generateCommentaryBatch(balls)
    ).rejects.toThrow();
  }
);