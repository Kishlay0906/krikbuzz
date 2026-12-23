import { expectTypeOf } from "vitest";
import type {
  Delivery,
  ScoreSnapshot
} from "../src/modules/cricket/cricket.types.js";

const four = {
  bowlerId: "away-1",
  extraType: "none",
  isLegal: true,
  batRuns: 4,
  extras: 0,
  wicket: false
} as const;

const wide = {
  ...four,
  extraType: "wide",
  isLegal: false,
  batRuns: 0,
  extras: 1
} as const;

expectTypeOf(four).toExtend<Delivery>();

expectTypeOf(wide).toExtend<Delivery>();

expectTypeOf({
  ...four,
  extraType: "noBall",
  isLegal: false,
  extras: 1
} as const).toExtend<Delivery>();

expectTypeOf({
  ...wide,
  isLegal: true
} as const).not.toExtend<Delivery>();

expectTypeOf({
  ...wide,
  batRuns: 4
} as const).not.toExtend<Delivery>();

expectTypeOf({
  ...four,
  extras: 1
} as const).not.toExtend<Delivery>();

type Chase = Extract<ScoreSnapshot, { innings: 2 }>;

expectTypeOf<Chase["target"]>().toEqualTypeOf<number>();