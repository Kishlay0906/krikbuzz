import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../utils/app-error.js";

export const requestLog: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  const start = performance.now();

  res.set("X-Request-Id", requestId);

  res.once("close", () => {
    const status = res.writableFinished ? res.statusCode : null;

    const level =
      status === null
        ? "warn"
        : status >= 500
          ? "error"
          : status >= 400
            ? "warn"
            : "info";

    console[level](
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level,
        requestId,
        method: req.method,
        route:
          typeof req.route?.path === "string"
            ? req.route.path
            : "unmatched",
        status,
        aborted: status === null,
        durationMs: Math.round(performance.now() - start)
      })
    );
  });

  next();
};

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "Route not found"));
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next
) => {
  if (res.headersSent) {
    return next(new Error("Response already started"));
  }

  if (
    error instanceof AppError &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  ) {
    const hideDetails =
      process.env.NODE_ENV === "production" &&
      error.code === "VALIDATION_ERROR";

    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: hideDetails ? "Invalid request body" : error.message
      }
    });

    return;
  }

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal server error"
    }
  });
};