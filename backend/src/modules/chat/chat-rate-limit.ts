import type { RequestHandler } from "express";
import { AppError } from "../../utils/app-error.js";

const LIMIT = 5;
const WINDOW_MS = 10_000;

export function createChatRateLimit(
  clock: () => number = () => performance.now()
): RequestHandler {
  const windows = new Map<string, number[]>();

  let nextCleanup = 0;

  return (req, res, next) => {
    if (!req.user) {
      return next(
        new AppError(
          401,
          "UNAUTHORIZED",
          "Sign in to chat."
        )
      );
    }

    const now = clock();
    const cutoff = now - WINDOW_MS;
    const id = req.user.id;

    if (now >= nextCleanup) {
      for (const [userId, times] of windows) {
        if (times.every(time => time <= cutoff)) {
          windows.delete(userId);
        }
      }

      nextCleanup = now + WINDOW_MS;
    }

    const recent = (windows.get(id) ?? []).filter(
      time => time > cutoff
    );

    const oldest = recent[0];

    if (recent.length >= LIMIT && oldest !== undefined) {
      const seconds = Math.ceil(
        (oldest - cutoff) / 1000
      );

      res.set("Retry-After", String(seconds));

      return next(
        new AppError(
          429,
          "CHAT_RATE_LIMITED",
          "Too many chat messages."
        )
      );
    }

    recent.push(now);

    windows.set(id, recent);

    next();
  };
}

export const chatRateLimit = createChatRateLimit();