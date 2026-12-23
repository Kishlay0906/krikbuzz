import type { Over } from "../../generated/prisma/client.js";
import type { RunBucket } from "../../generated/prisma/enums.js";

const rank: Record<RunBucket, number> = {
  low: 0,
  medium: 1,
  high: 2
};

export function bucketForRuns(totalRuns: number): RunBucket {
  if (!Number.isSafeInteger(totalRuns) || totalRuns < 0) {
    throw new RangeError(
      "Over total must be a non-negative integer"
    );
  }

  if (totalRuns <= 5) return "low";

  if (totalRuns <= 10) return "medium";

  return "high";
}

export function scorePrediction(
  predicted: RunBucket,
  over: Pick<Over, "status" | "totalRuns">
): 0 | 3 | 10 | null {
  if (over.status !== "closed") return null;

  const actual = bucketForRuns(over.totalRuns);

  const distance = Math.abs(
    rank[predicted] - rank[actual]
  );

  if (distance === 0) return 10;

  if (distance === 1) return 3;

  return 0;
}