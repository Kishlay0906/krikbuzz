import { fileURLToPath } from "node:url";
import { requireAuth } from "./middleware/require-auth.js";
import { apiCors } from "./middleware/origin.js";
import express from "express";
import { createPrismaClient } from "./db/prisma.js";
import {
  errorHandler,
  notFoundHandler,
  requestLog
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
app.use("/api", requestLog);

app.use("/api", (_req, res, next) => {
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer"
  });

  next();
});

app.use("/api", apiCors, jsonBody);

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});
const cookieName = "krikbuzz_session";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api"
} as const;

app.post("/api/auth/session", requireAuth, (req, res) => {
  const token = req.get("Authorization")?.split(/ +/)[1];

  if (!token) {
    return res.sendStatus(401);
  }

  return res
    .cookie(cookieName, token, {
      ...cookieOptions,
      maxAge: 60 * 60 * 1000
    })
    .json({
      user: req.user
    });
});

app.post("/api/auth/logout", (req, res) => {
  if (req.get("X-Krikbuzz") !== "1") {
    return res.sendStatus(403);
  }

  return res
    .clearCookie(cookieName, cookieOptions)
    .sendStatus(204);
});

app.use("/api", (req, _res, next) => {
  if (
    req.get("X-Krikbuzz") === "1" &&
    !req.get("Authorization")
  ) {
    const prefix = cookieName + "=";

    const token = req
      .get("Cookie")
      ?.split(/;\s*/)
      .find(part => part.startsWith(prefix))
      ?.slice(prefix.length);

    if (token) {
      req.headers.authorization = "Bearer " + token;
    }
  }

  next();
});

app.get(
  "/api/auth/session",

  (req, res, next) => {
    if (!req.get("Authorization")) {
      res.json({ user: null });
      return;
    }

    next();
  },

  requireAuth,

  (req, res) => {
    res.json({
      user: req.user
    });
  }
);

app.use("/api/auth", authRouter);

app.use("/api/matches", createMatchesRouter(getDatabase));

if (process.env.NODE_ENV === "production") {
  const web = fileURLToPath(
    new URL("../../frontend/dist/", import.meta.url)
  );

  app.use(express.static(web));

  app.get(
    ["/login", "/signup", "/matches/demo"],
    (_req, res) => {
      res.sendFile("index.html", {
        root: web
      });
    }
  );
}

app.use(notFoundHandler);

app.use(errorHandler);
