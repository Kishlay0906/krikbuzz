import express from "express";
import request from "supertest";
import { expect, it } from "vitest";

import {
  askSchema
} from "../src/modules/ask/ask.schema.js";

import {
  jsonBody,
  validateBody
} from "../src/middleware/validate.js";

import {
  errorHandler
} from "../src/middleware/error-handler.js";

const app = express();

app.use(jsonBody);

app.post("/ask", validateBody(askSchema), (req, res) => {
  res.json(req.body);
});

app.use(errorHandler);

it.each([
  [
    "  Who is the\n top scorer?  ",
    "Who is the top scorer?"
  ],
  [
    "सबसे ज़्यादा रन किसने बनाए?",
    "सबसे ज़्यादा रन किसने बनाए?"
  ],
  [
    "Kitne  sixes lage?",
    "Kitne sixes lage?"
  ],
  [
    "What was the wind speed?",
    "What was the wind speed?"
  ]
])("normalizes question %#", async (input, expected) => {
  await request(app)
    .post("/ask")
    .send({ question: input })
    .expect(200, { question: expected });
});

it("counts Unicode code points at the 500-character boundary", () => {
  const question = "A" + "🏏".repeat(499);

  expect(
    askSchema.parse({ question })
  ).toEqual({ question });

  expect(
    askSchema.safeParse({
      question: question + "?"
    }).success
  ).toBe(false);
});

it.each([
  {},
  { question: null },
  { question: 123 },
  { question: "  \n\t " },
  { question: "\u200B" },
  { question: "???" },
  { question: "Score\0" },
  { question: "Score\uD800" },
  {
    question: "Score?",
    matchId: "other"
  },
  {
    question: "Score?",
    userId: "another-fan"
  },
  {
    question: "Score?",
    answer: "999"
  }
])("rejects invalid body %#", async body => {
  const res = await request(app)
    .post("/ask")
    .send(body)
    .expect(400);

  expect(res.body.error.code).toBe(
    "VALIDATION_ERROR"
  );
});