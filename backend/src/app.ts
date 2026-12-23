import express from "express";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";

export const app = express();

app.disable("x-powered-by");

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use(notFoundHandler);

app.use(errorHandler);
