import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../utils/app-error.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "Route not found"));
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  next
) => {
  if (res.headersSent) {
    return next(error);
  }

  if (
    error instanceof AppError &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  ) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message
      }
    });

    return;
  }

  console.error("Unexpected server error:", req.method, req.path);

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal server error"
    }
  });
};
