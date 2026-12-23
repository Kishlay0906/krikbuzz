import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { expect, it } from "vitest";
import { createPrismaClient } from "../src/db/prisma.js";
import { hashPassword } from "../src/modules/auth/password.js";
import { createUserRepository } from "../src/modules/auth/user.repository.js";

it.runIf(process.env.RUN_DB_TESTS === "1")(
  "creates and reads a fan without exposing the password hash",
  async () => {
    if (!process.env.DATABASE_URL) {
      loadEnvFile(new URL("../../.env", import.meta.url));
    }

    const url = process.env.DATABASE_URL;

    if (!url) {
      throw new Error("DATABASE_URL is missing");
    }

    const email = `repo-${randomUUID()}@example.test`;
    const passwordHash = await hashPassword("Test-only password");

    const input = {
      email,
      name: "Test Fan",
      passwordHash
    };

    const rollback = new Error("Roll back test data");
    const db = createPrismaClient(url);

    try {
      const transaction = db.$transaction(async (tx) => {
        const users = createUserRepository(tx);

        expect(await users.findForLogin(email)).toBeNull();

        const fan = await users.createFan(input);

        expect(fan).toEqual({
          id: expect.any(String),
          email,
          name: "Test Fan",
          role: "fan"
        });

        expect(await users.findById(fan.id)).toEqual(fan);

        expect(await users.findForLogin(email)).toEqual({
          ...fan,
          passwordHash
        });

        await expect(users.createFan(input)).rejects.toMatchObject({
          code: "P2002"
        });

        throw rollback;
      });

      await expect(transaction).rejects.toBe(rollback);

      expect(
        await createUserRepository(db).findForLogin(email)
      ).toBeNull();
    } finally {
      await db.$disconnect();
    }
  },
  15000
);