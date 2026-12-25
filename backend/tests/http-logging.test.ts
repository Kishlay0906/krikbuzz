import express from "express";
import request from "supertest";
import { afterEach, expect, it, vi } from "vitest";
import { app } from "../src/app.js";
import {
  errorHandler,
  requestLog
} from "../src/middleware/error-handler.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("assigns a fresh ID and logs each health check once", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});

  const first = await request(app)
    .get("/api/health")
    .set("X-Request-Id", "fake");

  const second = await request(app)
    .get("/api/health")
    .expect(200);

  const id = first.headers["x-request-id"];

  expect(first.body).toEqual({ status: "ok" });
  expect(id).toBeTruthy();
  expect(id).not.toBe("fake");
  expect(id).not.toBe(second.headers["x-request-id"]);
  expect(log).toHaveBeenCalledTimes(2);

  expect(JSON.parse(log.mock.calls[0]![0])).toMatchObject({
    requestId: id,
    status: 200
  });
});

it("keeps unknown URLs out of logs", async () => {
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});

  await request(app)
    .get("/api/private-test?debug=private-test")
    .expect(404);

  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls[0]![0]).not.toContain("private-test");
});

it("hides validation details in production", async () => {
  vi.stubEnv("NODE_ENV", "production");

  vi.spyOn(console, "warn").mockImplementation(() => {});

  const res = await request(app)
    .post("/api/auth/login")
    .send({})
    .expect(400);

  expect(res.body.error).toEqual({
    code: "VALIDATION_ERROR",
    message: "Invalid request body"
  });
});

it("links a 500 to its log without exposing private data", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const probe = express();

  probe.use(requestLog, express.json());

  probe.post("/test/:id", () => {
    throw new Error("private-db");
  });

  probe.use(errorHandler);

  const res = await request(probe)
    .post("/test/private-id?key=private-query")
    .set("Authorization", "Bearer private-token")
    .send({ password: "private-password" })
    .expect(500);

  expect(res.body.error.code).toBe("INTERNAL_SERVER_ERROR");
  expect(res.text).not.toContain("private-");
  expect(log).toHaveBeenCalledTimes(1);

  const line = log.mock.calls[0]![0];

  expect(line).not.toContain("private-");

  expect(JSON.parse(line)).toMatchObject({
    status: 500,
    route: "/test/:id",
    requestId: res.headers["x-request-id"]
  });
});