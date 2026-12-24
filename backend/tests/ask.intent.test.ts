import { expect, it } from "vitest";
import { z } from "zod";

import {
  askIntentSchema
} from "../src/modules/ask/ask.intent.js";

it.each([
  ["top_scorer", "match"],
  ["most_wickets", "first"],
  ["score", "current"],
  ["run_rate", "second"],
  ["boundaries", "match"],
  ["sixes", "current"],
  ["runs_needed", "match"],
  ["unsupported", "match"]
])("accepts %s for %s", (intent, scope) => {
  const value = {
    intent,
    scope
  };

  expect(
    askIntentSchema.parse(value)
  ).toEqual(value);
});

it.each([
  {},

  {
    intent: "score"
  },

  {
    intent: "wind_speed",
    scope: "match"
  },

  {
    intent: "top_scorer",
    scope: "previous"
  },

  {
    intent: "score",
    scope: "match"
  },

  {
    intent: "runs_needed",
    scope: "first"
  },

  {
    intent: "unsupported",
    scope: "current"
  },

  {
    intent: "score",
    scope: "current",
    answer: "999"
  },

  {
    intent: "sixes",
    scope: "match",
    matchId: "other"
  }
])("rejects invalid classification %#", value => {
  expect(
    askIntentSchema.safeParse(value).success
  ).toBe(false);
});

it("exports a closed response schema for Gemini", () => {
  const schema = z.toJSONSchema(
    askIntentSchema,
    {
      target: "openapi-3.0"
    }
  );

  expect(schema.additionalProperties).toBe(false);

  expect(schema.required).toEqual([
    "intent",
    "scope"
  ]);
});