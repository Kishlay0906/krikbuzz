import { randomUUID } from "node:crypto";
import express from "express";
import { SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../src/app.js";
import { createPrismaClient } from "../src/db/prisma.js";
import { errorHandler } from "../src/middleware/error-handler.js";
import { requireAuth } from "../src/middleware/require-auth.js";
import { requireRole } from "../src/middleware/require-role.js";

const auth = request(app);

const signup = "/api/auth/signup";
const login = "/api/auth/login";

const me = (token: string) =>
  auth.get("/api/auth/me").set("Authorization", `Bearer ${token}`);

const guarded = express();

guarded.post("/admin", requireAuth, requireRole("admin"), (_req, res) => {
  res.sendStatus(204);
});

guarded.use(errorHandler);

function fan() {
  return {
    name: "Test Fan",
    email: `fan-${randomUUID()}@example.test`,
    password: randomUUID()
  };
}

describe.runIf(Boolean(process.env.AUTH_TEST_DB))(
  "authentication integration",
  () => {
    let db: ReturnType<typeof createPrismaClient>;

    beforeAll(() => {
      const url = process.env.DATABASE_URL;
      const name = process.env.AUTH_TEST_DB;

      if (
        !url ||
        !name?.startsWith("krikbuzz_test_") ||
        new URL(url).pathname !== "/" + name
      ) {
        throw new Error("Expected an isolated test database.");
      }

      db = createPrismaClient(url);
    });

    afterAll(async () => {
      await db?.$disconnect();
    });

    it("registers a fan, logs in and returns only public fields", async () => {
      const input = fan();
      const { email, name, password } = input;

      const created = await auth.post(signup).send(input).expect(201);

      const user = {
        id: expect.any(String),
        email,
        name,
        role: "fan"
      };

      expect(created.body).toEqual({
        token: expect.any(String),
        user
      });

      await me(created.body.token).expect(200, {
        user: created.body.user
      });

      const signedIn = await auth
        .post(login)
        .send({ email, password })
        .expect(200);

      expect(signedIn.body).toEqual({
        token: expect.any(String),
        user: created.body.user
      });

      await me(signedIn.body.token).expect(200, {
        user: created.body.user
      });
    });

    it("accepts only one simultaneous signup for an email", async () => {
      const input = fan();

      const results = await Promise.all([
        auth.post(signup).send(input),
        auth.post(signup).send({
          ...input,
          email: input.email.toUpperCase()
        })
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it("rejects both wrong passwords and unknown accounts", async () => {
      const input = fan();

      await auth.post(signup).send(input).expect(201);

      const wrong = await auth
        .post(login)
        .send({ email: input.email, password: "wrong" })
        .expect(401);

      const missing = await auth
        .post(login)
        .send({ email: fan().email, password: "wrong" })
        .expect(401);

      expect(wrong.body.error.code).toBe("INVALID_CREDENTIALS");
      expect(missing.body).toEqual(wrong.body);
    });

    it("rejects signup with a forged role", async () => {
      const input = fan();

      await auth
        .post(signup)
        .send({ ...input, role: "admin" })
        .expect(400);

      expect(
        await db.user.findUnique({
          where: { email: input.email }
        })
      ).toBeNull();
    });

    it("rejects altered and expired tokens", async () => {
      const { body } = await auth.post(signup).send(fan()).expect(201);

      const key = new TextEncoder().encode(process.env.JWT_SECRET);
      const now = Math.floor(Date.now() / 1000);

      const expired = await new SignJWT()
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setSubject(body.user.id)
        .setIssuer("krikbuzz")
        .setAudience("krikbuzz-api")
        .setIssuedAt(now - 60)
        .setExpirationTime(now - 1)
        .sign(key);

      await me(body.token + "x").expect(401);
      await me(expired).expect(401);
    });

    it("enforces the current role and rejects deleted accounts", async () => {
      const { body } = await auth.post(signup).send(fan()).expect(201);

      const where = { id: body.user.id };

      const access = () =>
        request(guarded)
          .post("/admin")
          .set("Authorization", `Bearer ${body.token}`);

      await access().expect(403);

      await db.user.update({
        where,
        data: { role: "admin" }
      });

      await access().expect(204);

      await db.user.update({
        where,
        data: { role: "fan" }
      });

      await access().expect(403);

      await db.user.delete({ where });

      await access().expect(401);
    });
  }
);