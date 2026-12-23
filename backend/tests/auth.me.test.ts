import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/app.js";
import { getUserFromToken } from "../src/modules/auth/auth.service.js";

vi.mock("../src/modules/auth/auth.service.js", () => ({
  getUserFromToken: vi.fn()
}));

const lookup = vi.mocked(getUserFromToken);
const url = "/api/auth/me";

const user = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  name: "Kishlay Anand",
  email: "kishlay@example.com",
  role: "fan" as const
};

describe("GET /api/auth/me", () => {
  beforeEach(() => {
    lookup.mockReset();
  });

  it("rejects requests without a token", async () => {
    await request(app).get(url).expect(401);

    expect(lookup).not.toHaveBeenCalled();
  });

  it("rejects a token that resolves to no user", async () => {
    lookup.mockResolvedValueOnce(null);

    await request(app)
      .get(url)
      .set("Authorization", "Bearer invalid")
      .expect(401);
  });

  it("returns only public fields and disables caching", async () => {
    const internalUser = {
      ...user,
      passwordHash: "test-only"
    };

    lookup.mockResolvedValueOnce(internalUser);

    await request(app)
      .get(url)
      .set("Authorization", "Bearer test")
      .expect("Cache-Control", "no-store")
      .expect(200, { user });

    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("returns the current role for the same token", async () => {
    const admin = {
      ...user,
      role: "admin" as const
    };

    lookup.mockResolvedValueOnce(admin).mockResolvedValueOnce(user);

    const me = () =>
      request(app).get(url).set("Authorization", "Bearer test");

    await me().expect(200, { user: admin });
    await me().expect(200, { user });
  });
});