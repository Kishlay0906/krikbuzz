import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { jsonBody, validateBody } from "../src/middleware/validate.js";
import { errorHandler } from "../src/middleware/error-handler.js";

const testApp = express();

testApp.use(jsonBody);

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().positive(),
  bucket: z.enum(["0-5", "6-10", "11+"])
});

testApp.post("/predict", validateBody(predictionSchema), (req, res) => {
  res.status(200).json(req.body);
});

testApp.use(errorHandler);

describe("Request validation middleware", () => {
  it("accepts a valid request", async () => {
    const response = await request(testApp).post("/predict").send({
      innings: 1,
      over: 5,
      bucket: "6-10"
    });

    expect(response.status).toBe(200);
  });

  it("rejects an invalid prediction bucket", async () => {
    const response = await request(testApp).post("/predict").send({
      innings: 1,
      over: 5,
      bucket: "20-30"
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects missing required fields", async () => {
    const response = await request(testApp).post("/predict").send({
      innings: 1
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects malformed JSON", async () => {
    const response = await request(testApp)
      .post("/predict")
      .set("Content-Type", "application/json")
      .send('{"innings":');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
  });

  it("rejects oversized requests", async () => {
    const response = await request(testApp)
      .post("/predict")
      .send({ text: "a".repeat(20000) });

    expect(response.status).toBe(413);
  });
});
