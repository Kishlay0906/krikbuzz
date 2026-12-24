import type { RequestHandler } from "express";
import { AppError } from "../utils/app-error.js";

type LimitOptions = {
  limit: number;
  windowMs: number;
  code: string;
  message: string;
};

export function createUserRateLimit(
  { limit, windowMs, code, message }: LimitOptions,
  clock: () => number = () => performance.now()
): RequestHandler {
  const windows = new Map<string, number[]>();
  let nextCleanup = 0;

  return (req, res, next) => {
    if (!req.user) {
      return next(
        new AppError(401, "UNAUTHORIZED", "Sign in required.")
      );
    }

    const now = clock();
    const cutoff = now - windowMs;
    const id = req.user.id;

    if (now >= nextCleanup) {
      for (const [userId, times] of windows) {
        if (times.every(time => time <= cutoff)) {
          windows.delete(userId);
        }
      }

      nextCleanup = now + windowMs;
    }

    const recent = (windows.get(id) ?? []).filter(
      time => time > cutoff
    );

    const oldest = recent[0];

    if (recent.length >= limit && oldest !== undefined) {
      const seconds = Math.ceil((oldest - cutoff) / 1000);

      res.set("Retry-After", String(seconds));

      return next(new AppError(429, code, message));
    }

    recent.push(now);

    windows.set(id, recent);

    next();
  };
}