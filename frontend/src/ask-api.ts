export const ASK_MAX_LENGTH = 500;

export class AskError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter: number;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter = 0
  ) {
    super(message);

    this.name = "AskError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function askValidationError(raw: string): string {
  const text = raw.trim();

  if (!/[\p{L}\p{N}]/u.test(text)) {
    return "Include at least one letter or number.";
  }

  if (text.includes("\0") || /\p{Cs}/u.test(text)) {
    return "Your question contains an invalid character.";
  }

  if (Array.from(text).length > ASK_MAX_LENGTH) {
    return "Use 500 characters or fewer.";
  }

  return "";
}

export async function askMatch(
  matchId: string,
  raw: string,
  signal?: AbortSignal
): Promise<string> {
  const error = askValidationError(raw);

  if (error) {
    throw new AskError(400, "INVALID_QUESTION", error);
  }

  const question = raw.trim().replace(/\s+/gu, " ");

  const timeout = AbortSignal.timeout(10000);

  const path =
    `/api/matches/${encodeURIComponent(matchId)}/ask`;

  try {
    const res = await fetch(path, {
      method: "POST",

      credentials: "same-origin",

      headers: {
        "Content-Type": "application/json",
        "X-Krikbuzz": "1"
      },

      body: JSON.stringify({ question }),

      signal: signal
        ? AbortSignal.any([signal, timeout])
        : timeout
    });

    const data = await res.json().catch(() => null);

    signal?.throwIfAborted();
    timeout.throwIfAborted();

    if (!res.ok) {
      const seconds = Number(
        res.headers.get("Retry-After")
      );

      const problem = data?.error;

      throw new AskError(
        res.status,

        typeof problem?.code === "string"
          ? problem.code
          : "ASK_FAILED",

        typeof problem?.message === "string"
          ? problem.message
          : "Could not get an answer.",

        Number.isSafeInteger(seconds) && seconds > 0
          ? seconds
          : 0
      );
    }

    if (
      typeof data?.answer !== "string" ||
      !data.answer.trim()
    ) {
      throw new AskError(
        502,
        "INVALID_RESPONSE",
        "The server returned an empty or invalid answer."
      );
    }

    return data.answer.trim();
  } catch (err) {
    signal?.throwIfAborted();

    if (err instanceof AskError) {
      throw err;
    }

    if (timeout.aborted) {
      throw new AskError(
        0,
        "TIMEOUT",
        "The request timed out. Please try again."
      );
    }

    throw new AskError(
      0,
      "NETWORK_ERROR",
      "Check your connection and try again."
    );
  }
}