import { describe, expect, it } from "vitest";
import { predictionSchema } from "../src/modules/predictions/prediction.schema.js";

const valid = {
  innings: 1,
  over: 2,
  bucket: "6-10"
};

describe("prediction request", () => {
  it.each(["0-5", "6-10", "11+"])("accepts bucket %s", bucket => {
    for (const innings of [1, 2]) {
      const body = {
        ...valid,
        innings,
        bucket
      };

      expect(predictionSchema.parse(body)).toEqual(body);
    }
  });

  it.each([
    { innings: 0 },
    { innings: 3 },
    { innings: "1" },
    { over: 0 },
    { over: -1 },
    { over: 1.5 },
    { over: "2" },
    { over: 2147483648 },
    { bucket: "5-10" },
    { bucket: "11" },
    { bucket: 6 },
    { userId: "another-fan" },
    { points: 10 }
  ])("rejects invalid fields %j", fields => {
    const result = predictionSchema.safeParse({
      ...valid,
      ...fields
    });

    expect(result.success).toBe(false);
  });

  it("requires a bucket", () => {
    const result = predictionSchema.safeParse({
      innings: 1,
      over: 2
    });

    expect(result.success).toBe(false);
  });
});