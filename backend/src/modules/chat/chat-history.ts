import { z } from "zod";
import type {
  Prisma,
  PrismaClient
} from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";

export const chatFields = {
  id: true,
  matchId: true,
  text: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      name: true
    }
  }
} as const satisfies Prisma.ChatMessageSelect;

const historyQuery = z.strictObject({
  limit: z.string()
    .regex(/^(?:[1-9]|[1-9][0-9]|100)$/)
    .transform(Number)
    .default(30),

  before: z.uuid().optional()
});

export async function readChatHistory(
  db: PrismaClient,
  matchId: string,
  query: unknown
) {
  const parsed = historyQuery.safeParse(query);

  if (!parsed.success) {
    throw new AppError(
      400,
      "INVALID_CHAT_QUERY",
      "Use limit 1-100 and a valid message ID for before."
    );
  }

  const { limit, before } = parsed.data;

  const match = await db.match.findUnique({
    where: { id: matchId },
    select: { id: true }
  });

  if (!match) {
    throw new AppError(
      404,
      "MATCH_NOT_FOUND",
      "Match not found"
    );
  }

  const where: Prisma.ChatMessageWhereInput = {
    matchId
  };

  if (before) {
    const cursor = await db.chatMessage.findFirst({
      where: {
        id: before,
        matchId
      },
      select: {
        id: true,
        createdAt: true
      }
    });

    if (!cursor) {
      throw new AppError(
        400,
        "INVALID_CHAT_CURSOR",
        "Unknown message for this match."
      );
    }

    where.OR = [
      {
        createdAt: {
          lt: cursor.createdAt
        }
      },
      {
        createdAt: cursor.createdAt,
        id: {
          lt: cursor.id
        }
      }
    ];
  }

  const rows = await db.chatMessage.findMany({
    where,
    orderBy: [
      { createdAt: "desc" },
      { id: "desc" }
    ],
    take: limit + 1,
    select: chatFields
  });

  const messages = rows.slice(0, limit).reverse();

  const nextBefore =
    rows.length > limit ? messages[0]?.id : null;

  return {
    messages,
    nextBefore
  };
}