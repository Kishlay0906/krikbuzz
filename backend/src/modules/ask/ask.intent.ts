import { z } from "zod";

export const MATCH_ONLY = [
  "target",
  "runs_needed",
  "required_run_rate",
  "current_batters",
  "last_ball",
  "match_result",
  "unsupported"
] as const;

export const INNINGS_ONLY = [
  "score",
  "overs",
  "run_rate"
] as const;

export const EITHER_SCOPE = [
  "top_scorer",
  "most_wickets",
  "wickets",
  "fours",
  "sixes",
  "boundaries",
  "extras"
] as const;

const matchOnly = new Set<string>(MATCH_ONLY);

const inningsOnly = new Set<string>(INNINGS_ONLY);

export const askIntentSchema = z.strictObject({
  intent: z.enum([
    ...MATCH_ONLY,
    ...INNINGS_ONLY,
    ...EITHER_SCOPE
  ]),

  scope: z.enum([
    "match",
    "current",
    "first",
    "second"
  ])
}).refine(({ intent, scope }) => {
  if (matchOnly.has(intent)) {
    return scope === "match";
  }

  if (inningsOnly.has(intent)) {
    return scope !== "match";
  }

  return true;
}, {
  path: ["scope"],
  message: "Invalid scope for this question category"
});

export type AskClassification =
  z.infer<typeof askIntentSchema>;

export type AskIntent =
  AskClassification["intent"];