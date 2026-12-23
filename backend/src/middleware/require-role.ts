import type { RequestHandler } from "express";
import type { PublicUser } from "../modules/auth/user.repository.js";
import { AppError } from "../utils/app-error.js";

export function requireRole(role: PublicUser["role"]): RequestHandler {
  return (req, res, next) => {
    if (!req.user) {
      res.set("WWW-Authenticate", "Bearer");

      return next(
        new AppError(
          401,
          "UNAUTHORIZED",
          "Authentication required."
        )
      );
    }

    if (req.user.role !== role) {
      return next(
        new AppError(
          403,
          "FORBIDDEN",
          "Insufficient permissions."
        )
      );
    }

    next();
  };
}