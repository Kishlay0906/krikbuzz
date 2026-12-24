import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";
import { formatAskAnswer } from "./ask.answer.js";
import { askSchema } from "./ask.schema.js";
import { readAskStats } from "./ask.stats.js";

type AskResult =
  | { ok: true; answer: string }
  | { ok: false; code: "ASK_UNAVAILABLE" };

export async function askMatch(
  db: PrismaClient,
  matchId: string,
  question: string
): Promise<AskResult> {
  const input = askSchema.parse({ question });

  const match = await db.match.findUnique({
    where: { id: matchId },
    select: { id: true }
  });

  if (!match) {
    throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");
  }

  const { classifyQuestion } = await import("./ask.classifier.js");

  const query = await classifyQuestion(input.question).catch(() => null);

  if (!query) {
    return { ok: false, code: "ASK_UNAVAILABLE" };
  }

  if (query.intent === "unsupported") {
    return {
      ok: true,
      answer: "I can't answer that from the recorded match data."
    };
  }

  const stats = await readAskStats(db, matchId, query);

  if (
    stats &&
    (stats.intent !== query.intent ||
      ("scope" in stats && stats.scope !== query.scope))
  ) {
    throw new Error("Ask statistics do not match the requested question");
  }

  return {
    ok: true,
    answer: formatAskAnswer(stats) ?? "That statistic is currently unavailable."
  };
}