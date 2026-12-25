import {
  registerPushRoutes
} from "../push/push.routes.js";
import { readPrediction } from "../predictions/read-prediction.js";
import { readSummaryHistory } from "../ai/summary-history.js";
import { createUserRateLimit } from "../../middleware/user-rate-limit.js";
import { askSchema, type AskInput } from "../ask/ask.schema.js";
import { askMatch } from "../ask/ask.service.js";
import {
  chatFields,
  readChatHistory
} from "../chat/chat-history.js";
import { matchRooms } from "../../realtime/match-rooms.js";
import { chatSchema, type ChatInput } from "../chat/chat.schema.js";
import { chatRateLimit } from "../chat/chat-rate-limit.js";

import { readLeaderboard } from "../predictions/leaderboard.js";
import { validateBody } from "../../middleware/validate.js";
import { predictionSchema } from "../predictions/prediction.schema.js";
import { submitPrediction } from "../predictions/prediction.service.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { simulateMatchBall } from "../cricket/simulator.js";
import { readScorecard } from "./detailed-scorecard.js";
import { parseSince, readBallsSince } from "./ball-history.js";
import { Router } from "express";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";
import { runRate } from "../cricket/scorecard.js";

const fields = {
  id: true,
  homeTeam: true,
  awayTeam: true,
  status: true,
  cycleId: true,
  lastSeq: true,
  innings: true,
  battingSide: true,
  oversPerInnings: true,
  runs: true,
  wickets: true,
  legalBalls: true,
  target: true,
  strikerId: true,
  nonStrikerId: true,
  updatedAt: true
} as const satisfies Prisma.MatchSelect;

type MatchRow = Prisma.MatchGetPayload<{
  select: typeof fields;
}>;

function snapshot(row: MatchRow) {
  const balls = row.legalBalls;

  const rate = runRate(row.runs, balls);

  return {
    ...row,
    overs: `${Math.floor(balls / 6)}.${balls % 6}`,
    runRate: rate === null ? null : Number(rate.toFixed(2))
  };
}

export function createMatchesRouter(getDb: () => PrismaClient) {
  const router = Router();
  registerPushRoutes(router, getDb);

  router.get("/", async (_req, res) => {
    const rows = await getDb().match.findMany({
      select: fields,
      orderBy: {
        id: "asc"
      }
    });

    res.set("Cache-Control", "no-store").json({
      matches: rows.map(snapshot)
    });
  });

  router.get("/:id", async (req, res) => {
    const row = await getDb().match.findUnique({
      where: {
        id: req.params.id
      },
      select: fields
    });

    if (!row) {
      throw new AppError(
        404,
        "MATCH_NOT_FOUND",
        "Match not found"
      );
    }

    res.set("Cache-Control", "no-store").json({
      match: snapshot(row)
    });
  });

    router.get("/:id/balls", async (req, res) => {
    const since = parseSince(req.query.since);

    const balls = await readBallsSince(
      getDb(),
      req.params.id,
      since
    );

    res.set("Cache-Control", "no-store").json({
      balls
    });
  });
  router.get("/:id/scorecard", async (req, res) => {
    const scorecard = await readScorecard(getDb(), req.params.id);

    res.set("Cache-Control", "no-store").json({ scorecard });
  });

    router.post<{ id: string }>(
    "/:id/simulate",
    requireAuth,
    requireRole("admin"),
    async (req, res) => {
      try {
        const delivery = await simulateMatchBall(
          getDb(),
          req.params.id
        );

        res.status(200).json({
          ball: {
            type: "ball",
            ...delivery
          }
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2025"
        ) {
          throw new AppError(
            404,
            "MATCH_NOT_FOUND",
            "Match not found"
          );
        }

        if (
          error instanceof Error &&
          [
            "Stale match state",
            "Stale demo restart",
            "Stale over state"
          ].includes(error.message)
        ) {
          throw new AppError(
            409,
            "MATCH_CHANGED",
            "Match changed. Refresh before retrying."
          );
        }

        throw error;
      }
    }
  );router.get<{ id: string }>(
  "/:id/predictions/me",
  requireAuth,
  async (req, res) => {
    if (!req.user) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Authentication required."
      );
    }

    const state = await readPrediction(
      getDb(),
      req.params.id,
      req.user.id
    );

    res
      .set("Cache-Control", "private, no-store")
      .json(state);
  }
);

    router.post<{ id: string }>(
    "/:id/predictions",
    requireAuth,
    validateBody(predictionSchema),
    async (req, res) => {
      if (!req.user) {
        throw new AppError(
          401,
          "UNAUTHORIZED",
          "Authentication required."
        );
      }

      const prediction = await submitPrediction(
        getDb(),
        req.params.id,
        req.user.id,
        req.body
      );

      res.status(201).json({ prediction });
    }
  );

    router.get("/:id/leaderboard", async (req, res) => {
    const result = await readLeaderboard(
      getDb(),
      req.params.id
    );

    res.set("Cache-Control", "no-store").json(result);
  });
    router.post<{ id: string }>(
    "/:id/chat",
    requireAuth,
    validateBody(chatSchema),
    chatRateLimit,
    async (req, res, next) => {
      const match = await getDb().match.findUnique({
        where: { id: req.params.id },
        select: { id: true }
      });

      if (!match) {
        throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");
      }

      const { moderateChat } = await import("../chat/moderation.js");
      await moderateChat(req, res, next);
    },
    async (req, res) => {
      if (!req.user) {
        throw new AppError(401, "UNAUTHORIZED", "Sign in to chat.");
      }

      const { text }: ChatInput = req.body;

      const message = await getDb().chatMessage.create({
        data: {
          matchId: req.params.id,
          userId: req.user.id,
          text
        },
       select: chatFields
      });

      matchRooms.publish({
  type: "chat",
  matchId: message.matchId,
  message
});

res.status(201).json({ message });
    }
  );
    router.get("/:id/chat", async (req, res) => {
    const history = await readChatHistory(
      getDb(),
      req.params.id,
      req.query
    );

    res.set("Cache-Control", "no-store").json(history);
  });
  const askRateLimit = createUserRateLimit({
    limit: 10,
    windowMs: 60_000,
    code: "ASK_RATE_LIMITED",
    message: "Too many questions. Please try again shortly."
  });

  router.post<{ id: string }>(
    "/:id/ask",
    requireAuth,
    validateBody(askSchema),
    askRateLimit,
    async (req, res) => {
      const { question }: AskInput = req.body;

      const result = await askMatch(
        getDb(),
        req.params.id,
        question
      );

      res.set("Cache-Control", "no-store");

      if (!result.ok) {
        res.status(503).json({
          error: {
            code: result.code,
            message: "Ask the Match is temporarily unavailable. Please try again."
          }
        });

        return;
      }

      res.status(200).json({
        answer: result.answer
      });
    }
  );

    router.get("/:id/summaries", async (req, res) => {
    const result = await readSummaryHistory(
      getDb(),
      req.params.id,
      req.query
    );

    res.set("Cache-Control", "no-store").json(result);
  });
  return router;
}