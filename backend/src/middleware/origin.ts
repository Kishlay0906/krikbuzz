import type { RequestHandler } from "express";
import { AppError } from "../utils/app-error.js";

const configured = process.env.CLIENT_ORIGIN;

const allowed = configured
  ? new URL(configured).origin
  : undefined;

export function isAllowedOrigin(
  origin: string | undefined
) {
  if (origin === undefined) return true;

  return origin !== "null" && origin === allowed;
}

export const apiCors: RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;

  res.vary("Origin");

  if (!isAllowedOrigin(origin)) {
    return next(
      new AppError(
        403,
        "ORIGIN_DENIED",
        "Origin not allowed"
      )
    );
  }

  if (origin === undefined) {
    return next();
  }

  res.set("Access-Control-Allow-Origin", origin);

  res.set(
    "Access-Control-Expose-Headers",
    "Retry-After"
  );

  if (req.method !== "OPTIONS") {
    return next();
  }

  res.set(
    "Access-Control-Allow-Methods",
    "GET, HEAD, POST, OPTIONS"
  );

  res.set(
    "Access-Control-Allow-Headers",
    "Authorization, Content-Type"
  );

  res.set("Access-Control-Max-Age", "600");

  res.status(204).end();
};