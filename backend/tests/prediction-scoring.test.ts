import { describe, expect, it } from "vitest";
import {
  bucketForRuns,
  scorePrediction
} from "../src/modules/predictions/prediction-scoring.js";

describe("prediction scoring", () => {
  it.each([
    [0, 10, 3, 0],
    [5, 10, 3, 0],
    [6, 3, 10, 3],
    [10, 3, 10, 3],
    [11, 0, 3, 10],
    [24, 0, 3, 10]
  ] as const)(
    "scores all three picks for %i runs",
    (totalRuns, low, medium, high) => {
      const over = {
        status: "closed",
        totalRuns
      } as const;

      expect(scorePrediction("low", over)).toBe(low);

      expect(scorePrediction("medium", over)).toBe(medium);

      expect(scorePrediction("high", over)).toBe(high);
    }
  );

  it.each(["open", "started", "voided"] as const)(
    "leaves a %s over unscored",
    status => {
      expect(
        scorePrediction("low", {
          status,
          totalRuns: 0
        })
      ).toBeNull();
    }
  );

  it.each([-1, 1.5, NaN])(
    "rejects an invalid total of %s",
    total => {
      expect(() => bucketForRuns(total)).toThrow(RangeError);
    }
  );
});