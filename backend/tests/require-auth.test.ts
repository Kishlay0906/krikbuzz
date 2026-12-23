import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { errorHandler } from "../src/middleware/error-handler.js";
import { requireAuth } from "../src/middleware/require-auth.js";
import { getUserFromToken } from "../src/modules/auth/auth.service.js";

vi.mock("../src/modules/auth/auth.service.js", () => ({
  getUserFromToken: vi.fn()
}));

const app = express();
const lookup = vi.mocked(getUserFromToken);

app.get("/private", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.use(errorHandler);

describe("requireAuth", () => {
  beforeEach(() => {
    lookup.mockReset();
  });

  it("rejects a missing header", async () => {
    await request(app)
      .get("/private")
      .expect("WWW-Authenticate", "Bearer")
      .expect(401);

    expect(lookup).not.toHaveBeenCalled();
  });

  it.each(["Basic abc", "Bearer", "Bearer a b"])(
    "rejects %s",
    async (header) => {
      await request(app)
        .get("/private")
        .set("Authorization", header)
        .expect(401);

      expect(lookup).not.toHaveBeenCalled();
    }
  );

  it("rejects a token with no matching user", async () => {
    lookup.mockResolvedValueOnce(null);

    await request(app)
      .get("/private")
      .set("Authorization", "Bearer expired")
      .expect(401);
  });

  it("attaches the current user to the request", async () => {
    const user = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "Kishlay",
      email: "kishlay@example.com",
      role: "fan" as const
    };

    lookup.mockResolvedValueOnce(user);

    await request(app)
      .get("/private")
      .set("Authorization", "Bearer test-token")
      .expect(200, { user });

    expect(lookup).toHaveBeenCalledWith("test-token");
  });
});