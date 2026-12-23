import express from "express";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { jsonBody } from "./middleware/validate.js";
import { authRouter } from "./modules/auth/auth.routes.js";

export const app = express();

app.disable("x-powered-by");

app.use(jsonBody);

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});
app.use("/api/auth", authRouter);
app.use(notFoundHandler);

app.use(errorHandler);
