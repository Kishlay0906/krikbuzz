import express, { type RequestHandler } from "express";
import { z } from "zod";
import { AppError } from "../utils/app-error.js";

const parseJson = express.json({ limit: "16kb" });

export const jsonBody: RequestHandler = (req, res, next) => {
  parseJson(req, res, (error?: unknown) => {
    if (error instanceof Error && "type" in error) {
      if (error.type === "entity.parse.failed") {
        return next(new AppError(400, "INVALID_JSON", "Invalid JSON body"));
      }

      if (error.type === "entity.too.large") {
        return next(
          new AppError(413, "PAYLOAD_TOO_LARGE", "Request body too large")
        );
      }
    }

    next(error);
  });
};

export function validateBody(schema: z.ZodType): RequestHandler {
  return async (req, _res, next) => {
    const result = await schema.safeParseAsync(req.body);

    if (!result.success) {
      const message = result.error.issues
        .map((issue) => {
          const field = issue.path.join(".") || "body";

          return `${field}: ${issue.message}`;
        })
        .join(", ");

      return next(new AppError(400, "VALIDATION_ERROR", message));
    }

    req.body = result.data;

    next();
  };
}
