export const buckets = ["0-5", "6-10", "11+"] as const;

export type PredictionInput = {
  innings: 1 | 2;
  over: number;
  bucket: (typeof buckets)[number];
};

export type Prediction = PredictionInput & {
  matchId: string;
  cycleId: number;
};

export type Standing = {
  rank: number;
  userId: string;
  name: string;
  points: number;
};

export type Leaderboard = {
  matchId: string;
  cycleId: number;
  leaderboard: Standing[];
};

export class PredictionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "PredictionError";
    this.status = status;
    this.code = code;
  }
}

async function request(
  matchId: string,
  input: PredictionInput | "leaderboard" | "predictions/me" = "leaderboard"
) {
  const action = typeof input === "string"
    ? input
    : "predictions";

  const pick = typeof input === "string"
    ? undefined
    : input;

  const path = `/api/matches/${encodeURIComponent(matchId)}/${action}`;

  let res: Response;

  try {
    res = await fetch(path, {
      method: pick ? "POST" : "GET",
      credentials: "same-origin",

     headers: pick
  ? {
      "X-Krikbuzz": "1",
      "Content-Type": "application/json"
    }
  : {
      "X-Krikbuzz": "1"
    },

      body: pick && JSON.stringify({
        innings: pick.innings,
        over: pick.over,
        bucket: pick.bucket
      }),

      signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new PredictionError(
      0,
      "NETWORK_ERROR",
      pick
        ? "Could not confirm your prediction. Check before retrying."
        : "Could not load prediction data. Please retry."
    );
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const error = data?.error;

    throw new PredictionError(
      res.status,
      typeof error?.code === "string"
        ? error.code
        : "REQUEST_FAILED",
      typeof error?.message === "string"
        ? error.message
        : "Request failed."
    );
  }

  return data;
}

export async function submitPrediction(
  matchId: string,
  pick: PredictionInput
): Promise<Prediction> {
  const data = await request(matchId, pick);

  const saved = data?.prediction;

  if (
    saved?.matchId !== matchId ||
    !Number.isInteger(saved.cycleId) ||
    saved.innings !== pick.innings ||
    saved.over !== pick.over ||
    saved.bucket !== pick.bucket
  ) {
    throw new PredictionError(
      502,
      "INVALID_RESPONSE",
      "Could not confirm your prediction."
    );
  }

  return saved;
}

function isStanding(row: unknown): row is Standing {
  if (!row || typeof row !== "object") return false;

  const r = row as Partial<Standing>;

  return (
    typeof r.userId === "string" &&
    typeof r.name === "string" &&
    Number.isInteger(r.rank) &&
    Number.isInteger(r.points)
  );
}

export async function getLeaderboard(
  matchId: string
): Promise<Leaderboard> {
  const data = await request(matchId);

  if (
    data?.matchId !== matchId ||
    !Number.isInteger(data.cycleId) ||
    !Array.isArray(data.leaderboard) ||
    !data.leaderboard.every(isStanding)
  ) {
    throw new PredictionError(
      502,
      "INVALID_RESPONSE",
      "Invalid leaderboard response."
    );
  }

  return data;
}
export type PredictionState = {
  matchId: string;
  cycleId: number;
  lastSeq: number;

  window: {
    innings: 1 | 2;
    over: number;
    bucket: PredictionInput["bucket"] | null;
  } | null;
};

export async function getMyPrediction(
  matchId: string
): Promise<PredictionState> {
  const data = await request(matchId, "predictions/me");

  const target = data?.window;

  if (
    data?.matchId !== matchId ||
    !Number.isInteger(data.cycleId) ||
    !Number.isInteger(data.lastSeq) ||
    (
      target !== null &&
      (
        (target?.innings !== 1 && target?.innings !== 2) ||
        !Number.isInteger(target.over) ||
        target.over < 1 ||
        (
          target.bucket !== null &&
          !buckets.includes(target.bucket)
        )
      )
    )
  ) {
    throw new PredictionError(
      502,
      "INVALID_RESPONSE",
      "Invalid prediction window."
    );
  }

  return data;
}