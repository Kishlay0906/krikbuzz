import { requireAuth } from "../../middleware/require-auth.js";
import { Router } from "express";
import { validateBody } from "../../middleware/validate.js";
import {
  loginSchema,
  signupSchema,
  type LoginInput,
  type SignupInput
} from "./auth.schema.js";

export const authRouter = Router();

authRouter.post("/signup", validateBody(signupSchema), async (req, res, next) => {
  try {
    const { signup } = await import("./auth.service.js");

    const input: SignupInput = req.body;

    const result = await signup(input);

    res.status(201).set("Cache-Control", "no-store").json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const { login } = await import("./auth.service.js");

    const input: LoginInput = req.body;

    const result = await login(input);

    res.status(200).set("Cache-Control", "no-store").json(result);
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuth, (req, res) => {
  if (!req.user) {
    throw new Error("Expected requireAuth to set req.user.");
  }

  const { id, name, email, role } = req.user;

  res.status(200).set("Cache-Control", "no-store").json({
    user: {
      id,
      name,
      email,
      role
    }
  });
});