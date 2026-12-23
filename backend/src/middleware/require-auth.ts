import type { RequestHandler } from "express";
import type { PublicUser } from "../modules/auth/user.repository.js";
import { AppError } from "../utils/app-error.js";

declare module "express-serve-static-core" {
  interface Request {
    user?: PublicUser;
  }
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const header = req.get("Authorization");

    const token = header?.match(/^Bearer +(\S+)$/i)?.[1];

    if (!token) {
      res.set("WWW-Authenticate", "Bearer");

      return next(
        new AppError(401, "UNAUTHORIZED", "Bearer token required.")
      );
    }

    const { getUserFromToken } = await import(
      "../modules/auth/auth.service.js"
    );

    const user = await getUserFromToken(token);

    if (!user) {
      res.set("WWW-Authenticate", 'Bearer error="invalid_token"');

      return next(
        new AppError(401, "UNAUTHORIZED", "Invalid or expired token.")
      );
    }

    req.user = user;

    next();
  } catch (error) {
    next(error);
  }
};