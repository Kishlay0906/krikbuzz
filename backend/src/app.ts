import express from "express";
import { createPrismaClient } from "./db/prisma.js";
import {
  errorHandler,
  notFoundHandler
} from "./middleware/error-handler.js";
import { jsonBody } from "./middleware/validate.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { createMatchesRouter } from "./modules/matches/matches.routes.js";

let db: ReturnType<typeof createPrismaClient> | undefined;

export function getDatabase() {
  if (db) return db;

  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error("DATABASE_URL is missing");
  }

  db = createPrismaClient(url);

  return db;
}

export const app = express();

app.disable("x-powered-by");

app.use(jsonBody);

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRouter);

app.use("/api/matches", createMatchesRouter(getDatabase));

app.use(notFoundHandler);

app.use(errorHandler);
