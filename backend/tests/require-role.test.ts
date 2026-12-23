import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { errorHandler } from "../src/middleware/error-handler.js";
import { requireAuth } from "../src/middleware/require-auth.js";
import { requireRole } from "../src/middleware/require-role.js";
import { getUserFromToken } from "../src/modules/auth/auth.service.js";

vi.mock("../src/modules/auth/auth.service.js", () => ({
  getUserFromToken: vi.fn()
}));

const app = express();
const lookup = vi.mocked(getUserFromToken);
const simulate = vi.fn();

const url = "/api/matches/demo/simulate";

const fan = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  email: "fan@example.com",
  name: "Test Fan",
  role: "fan" as const
};

const admin = {
  ...fan,
  role: "admin" as const
};

app.use(express.json());

app.post(
  "/api/matches/:id/simulate",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    simulate(req.params.id);
    res.sendStatus(204);
  }
);

app.use(errorHandler);

describe("admin-only match simulation", () => {
  beforeEach(() => {
    lookup.mockReset();
    simulate.mockClear();
  });

  it("returns 401 without a token", async () => {
    await request(app).post(url).expect(401);

    expect(simulate).not.toHaveBeenCalled();
  });

  it("returns 403 for a signed-in fan", async () => {
    lookup.mockResolvedValueOnce(fan);

    await request(app)
      .post(url)
      .set("Authorization", "Bearer test")
      .expect(403);

    expect(simulate).not.toHaveBeenCalled();
  });

  it("ignores an admin role supplied in the request body", async () => {
    lookup.mockResolvedValueOnce(fan);

    await request(app)
      .post(url)
      .set("Authorization", "Bearer test")
      .send({ role: "admin" })
      .expect(403);

    expect(simulate).not.toHaveBeenCalled();
  });

  it("allows an admin and blocks the same token after demotion", async () => {
    lookup.mockResolvedValueOnce(admin).mockResolvedValueOnce(fan);

    await request(app)
      .post(url)
      .set("Authorization", "Bearer test")
      .expect(204);

    await request(app)
      .post(url)
      .set("Authorization", "Bearer test")
      .expect(403);

    expect(simulate).toHaveBeenCalledTimes(1);
    expect(simulate).toHaveBeenCalledWith("demo");
  });
});