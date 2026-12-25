import { ECDH } from "node:crypto";
import type { Router } from "express";
import { z } from "zod";

import type {
  PrismaClient
} from "../../generated/prisma/client.js";

import {
  requireAuth
} from "../../middleware/require-auth.js";

import {
  createUserRateLimit
} from "../../middleware/user-rate-limit.js";

import {
  validateBody
} from "../../middleware/validate.js";

import {
  AppError
} from "../../utils/app-error.js";

const hosts = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com"
]);

export const endpoint = z.string().max(2048).refine(value => {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      hosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      url.pathname.length > 1 &&
      url.href === value
    );
  } catch {
    return false;
  }
}, "Invalid or unsupported push endpoint.");

const key = (length: number) =>
  z.string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine(value => {
      const bytes = Buffer.from(value, "base64url");

      return (
        bytes.length === length &&
        bytes.toString("base64url") === value
      );
    });

const publicKey = key(65).refine(value => {
  try {
    const bytes = Buffer.from(value, "base64url");

    return (
      bytes[0] === 4 &&
      ECDH.convertKey(bytes, "prime256v1").length === 65
    );
  } catch {
    return false;
  }
});

const device = z.strictObject({
  endpoint
});

const subscription = z.strictObject({
  endpoint,

  expirationTime: z.number().nullable().optional(),

  keys: z.strictObject({
    p256dh: publicKey,
    auth: key(16)
  })
});

export function registerPushRoutes(
  router: Router,
  getDb: () => PrismaClient
) {
  const limit = createUserRateLimit({
    limit: 20,
    windowMs: 60000,
    code: "PUSH_RATE_LIMITED",
    message: "Too many notification requests. Try again shortly."
  });

  // Retrieve the public VAPID key

  router.get(
    "/push/public-key",
    requireAuth,
    (_req, res) => {
      const publicKey =
        process.env.VAPID_PUBLIC_KEY?.trim();

      if (
        !publicKey ||
        !process.env.VAPID_PRIVATE_KEY ||
        !process.env.VAPID_SUBJECT
      ) {
        res.status(503).json({
          error: {
            code: "PUSH_UNAVAILABLE",
            message: "Notifications unavailable."
          }
        });

        return;
      }

      res.json({ publicKey });
    }
  );

  // Subscribe to wicket notifications

  router.post<{ id: string }>(
    "/:id/push/subscribe",
    requireAuth,
    limit,
    validateBody(subscription),

    async (req, res) => {
      const db = getDb();

      const matchId = req.params.id;
      const userId = req.user!.id;

      const {
        endpoint,
        keys
      }: z.infer<typeof subscription> = req.body;

      const match = await db.match.findUnique({
        where: {
          id: matchId
        },
        select: {
          id: true
        }
      });

      if (!match) {
        throw new AppError(
          404,
          "MATCH_NOT_FOUND",
          "Match not found."
        );
      }

      const where = {
        matchId,
        userId,
        endpoint
      };

      const inserted =
        await db.pushSubscription.createMany({
          data: [
            {
              ...where,
              ...keys
            }
          ],
          skipDuplicates: true
        });

      if (!inserted.count) {
        const updated =
          await db.pushSubscription.updateMany({
            where,
            data: keys
          });

        if (!updated.count) {
          throw new AppError(
            409,
            "PUSH_CONFLICT",
            "Subscription belongs to another account."
          );
        }
      }

      res.json({
        subscribed: true
      });
    }
  );

  // Check subscription status

  router.post<{ id: string }>(
    "/:id/push/status",
    requireAuth,
    limit,
    validateBody(device),

    async (req, res) => {
      const found =
        await getDb().pushSubscription.findFirst({
          where: {
            userId: req.user!.id,
            matchId: req.params.id,
            endpoint: req.body.endpoint
          },

          select: {
            id: true
          }
        });

      res.json({
        subscribed: Boolean(found)
      });
    }
  );

  // Unsubscribe from wicket notifications

  router.post<{ id: string }>(
    "/:id/push/unsubscribe",
    requireAuth,
    limit,
    validateBody(device),

    async (req, res) => {
      await getDb().pushSubscription.deleteMany({
        where: {
          userId: req.user!.id,
          matchId: req.params.id,
          endpoint: req.body.endpoint
        }
      });

      res.json({
        subscribed: false
      });
    }
  );
}