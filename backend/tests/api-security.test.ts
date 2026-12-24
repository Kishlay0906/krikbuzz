import request from "supertest";
import { expect, it } from "vitest";
import { app } from "../src/app.js";

const ask = () =>
  request(app).post("/api/matches/demo/ask");

function body(bytes: number) {
  const overhead = Buffer.byteLength(
    JSON.stringify({ question: "" })
  );

  return {
    question: "a".repeat(bytes - overhead)
  };
}

it("sets security headers without changing the health contract", async () => {
  const res = await request(app)
    .get("/api/health")
    .expect(200, { status: "ok" });

  expect(res.headers["x-powered-by"]).toBeUndefined();

  expect(res.headers["cache-control"]).toBe("no-store");

  expect(res.headers["x-content-type-options"])
    .toBe("nosniff");

  expect(res.headers["x-frame-options"])
    .toBe("DENY");

  expect(res.headers["content-security-policy"])
    .toContain("frame-ancestors 'none'");

  expect(res.headers["referrer-policy"])
    .toBe("no-referrer");
});

it("lets exactly 16 KiB reach authentication", async () => {
  await ask()
    .send(body(16384))
    .expect(401);
});

it("rejects one byte over the limit before authentication", async () => {
  const res = await ask()
    .send(body(16385))
    .expect(413);

  expect(res.body.error.code)
    .toBe("PAYLOAD_TOO_LARGE");

  expect(res.headers["x-content-type-options"])
    .toBe("nosniff");
});

it("rejects malformed JSON", async () => {
  const res = await ask()
    .type("json")
    .send("{")
    .expect(400);

  expect(res.body.error.code)
    .toBe("INVALID_JSON");
});

it("rejects plain text bodies", async () => {
  const res = await ask()
    .type("text")
    .send("Score?")
    .expect(415);

  expect(res.body.error.code)
    .toBe("UNSUPPORTED_MEDIA_TYPE");
});

it("rejects compressed JSON", async () => {
  const res = await ask()
    .set("Content-Encoding", "gzip")
    .send({})
    .expect(415);

  expect(res.body.error.code)
    .toBe("UNSUPPORTED_ENCODING");
});

it("allows a bodyless simulation request to reach authentication", async () => {
  await request(app)
    .post("/api/matches/demo/simulate")
    .expect(401);
});