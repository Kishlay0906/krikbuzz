import { randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { createPrismaClient } from "../../db/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../utils/app-error.js";
import type { LoginInput, SignupInput } from "./auth.schema.js";
import { hashPassword, verifyPassword } from "./password.js";
import { createTokenService } from "./token.js";
import { createUserRepository } from "./user.repository.js";

const db = createPrismaClient(env.DATABASE_URL);
const tokens = createTokenService(env.JWT_SECRET);
const users = createUserRepository(db);
const dummyHash = await hashPassword(randomUUID());

export async function signup({ email, name, password }: SignupInput) {
  const passwordHash = await hashPassword(password);

  try {
    return await db.$transaction(async (tx) => {
      const transactionUsers = createUserRepository(tx);

      const user = await transactionUsers.createFan({
        email,
        name,
        passwordHash
      });

      const token = await tokens.sign(user.id);

      return { token, user };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        409,
        "EMAIL_IN_USE",
        "Email is already registered."
      );
    }

    throw error;
  }
}

export async function login({ email, password }: LoginInput) {
  const account = await users.findForLogin(email);

  const valid = await verifyPassword(
    account?.passwordHash ?? dummyHash,
    password
  );

  if (!account || !valid) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password."
    );
  }

  const { id, name, role } = account;

  const token = await tokens.sign(id);

  return {
    token,
    user: {
      id,
      name,
      email: account.email,
      role
    }
  };
}

export async function getUserFromToken(token: string) {
  const userId = await tokens.verify(token);

  if (!userId) {
    return null;
  }

  return users.findById(userId);
}