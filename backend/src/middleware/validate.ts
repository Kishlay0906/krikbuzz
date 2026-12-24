import express, { type RequestHandler } from "express";
import { z } from "zod";
import { AppError } from "../utils/app-error.js";

const MAX_BODY_BYTES = 16 * 1024;

const parseJson = express.json({
  limit: MAX_BODY_BYTES,
  inflate: false
});

export const jsonBody: RequestHandler = (req, res, next) => {
  const length = Number(req.headers["content-length"] ?? 0);

  const hasBody =
    length > 0 ||
    req.headers["transfer-encoding"] !== undefined;

  if (length > MAX_BODY_BYTES) {
    return next(
      new AppError(
        413,
        "PAYLOAD_TOO_LARGE",
        "Request body too large"
      )
    );
  }

  if (hasBody && !req.is("application/json")) {
    return next(
      new AppError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Use application/json"
      )
    );
  }

  parseJson(req, res, (error?: unknown) => {
    if (error instanceof Error && "type" in error) {
      switch (error.type) {
        case "entity.parse.failed":
          return next(
            new AppError(
              400,
              "INVALID_JSON",
              "Invalid JSON body"
            )
          );

        case "entity.too.large":
          return next(
            new AppError(
              413,
              "PAYLOAD_TOO_LARGE",
              "Request body too large"
            )
          );

        case "charset.unsupported":
        case "encoding.unsupported":
          return next(
            new AppError(
              415,
              "UNSUPPORTED_ENCODING",
              "Use uncompressed UTF-8 JSON"
            )
          );
      }
    }

    next(error);
  });
};

export function validateBody(
  schema: z.ZodType
): RequestHandler {
  return async (req, _res, next) => {
    const result = await schema.safeParseAsync(req.body);

    if (!result.success) {
      const message = result.error.issues
        .map((issue) => {
          const field = issue.path.join(".") || "body";

          return `${field}: ${issue.message}`;
        })
        .join(", ");

      return next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          message
        )
      );
    }

    req.body = result.data;

    next();
  };
}