import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { errorHandler } from "../src/middleware/error-handler.js";

import {
  createChatRateLimit
} from "../src/modules/chat/chat-rate-limit.js";

function setup() {
  let now = 0;

  const app = express();

  // Test-only identity. The real route will use requireAuth.
  app.use((req, _res, next) => {
    const id = req.get("X-Test-User");

    if (id) {
      req.user = {
        id,
        name: id,
        email: "fan@example.test",
        role: "fan"
      };
    }

    next();
  });

  app.post(
    "/chat",
    createChatRateLimit(() => now),
    (_req, res) => {
      res.sendStatus(204);
    }
  );

  app.use(errorHandler);

  return {
    send: (id: string) =>
      request(app)
        .post("/chat")
        .set("X-Test-User", id),

    at: (ms: number) => {
      now = ms;
    }
  };
}

describe("chat rate limit", () => {
  it("allows five, rejects the sixth and isolates fans", async () => {
    const { send } = setup();

    for (let i = 0; i < 5; i++) {
      await send("a").expect(204);
    }

    const res = await send("a")
      .expect(429)
      .expect("Retry-After", "10");

    expect(res.body.error.code).toBe(
      "CHAT_RATE_LIMITED"
    );

    await send("b").expect(204);
  });

  it("expires each message separately at exactly ten seconds", async () => {
    const { send, at } = setup();

    await send("a").expect(204);

    at(4000);

    for (let i = 0; i < 4; i++) {
      await send("a").expect(204);
    }

    at(9999);

    await send("a")
      .expect(429)
      .expect("Retry-After", "1");

    at(10000);

    await send("a").expect(204);

    await send("a")
      .expect(429)
      .expect("Retry-After", "4");

    at(14000);

    await send("a").expect(204);
  });

  it("admits only five simultaneous requests", async () => {
    const { send } = setup();

    const results = await Promise.all(
      Array.from(
        { length: 8 },
        () => send("a")
      )
    );

    expect(
      results.filter(r => r.status === 204)
    ).toHaveLength(5);

    expect(
      results.filter(r => r.status === 429)
    ).toHaveLength(3);
  });

  it("requires an authenticated user", async () => {
    await setup().send("").expect(401);
  });
});