import request from "supertest";
import { expect, it } from "vitest";
import { app } from "../src/app.js";

it("returns 404 for an unknown API route", async () => {
  const response = await request(app).get("/api/does-not-exist");

  expect(response.status).toBe(404);
});