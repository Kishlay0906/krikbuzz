import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../src/app.js";

describe("GET /api/health", () => {
  it("returns HTTP 200 without authentication", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
  });

  it("returns JSON content type", async () => {
    const response = await request(app).get("/api/health");

    expect(response.headers["content-type"]).toMatch(/^application\/json\b/i);
  });

  it("returns the exact required response body", async () => {
    const response = await request(app).get("/api/health");

    expect(response.body).toStrictEqual({
      status: "ok"
    });
  });
});