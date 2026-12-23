import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { chatSchema } from "../src/modules/chat/chat.schema.js";

import {
  jsonBody,
  validateBody
} from "../src/middleware/validate.js";

import { errorHandler } from "../src/middleware/error-handler.js";

const app = express();

app.use(jsonBody);

app.post("/chat", validateBody(chatSchema), (req, res) => {
  res.json(req.body);
});

app.use(errorHandler);

describe("chat validation", () => {
  it("trims a multilingual fan message", async () => {
    await request(app)
      .post("/chat")
      .send({
        text: "  क्या शॉट! 🔥  "
      })
      .expect(200, {
        text: "क्या शॉट! 🔥"
      });
  });

  it("accepts 500 emoji after trimming", () => {
    const text = "🔥".repeat(500);

    expect(
      chatSchema.parse({
        text: ` ${text} `
      })
    ).toEqual({ text });
  });

  it.each([
    {},
    { text: null },
    { text: 123 },
    { text: "" },
    { text: " \n\t " },
    { text: "\u200B" },
    { text: "Hello\0" },
    { text: "Hi\uD800" },
    { text: "🔥".repeat(501) },
    { text: "Six!", userId: "another-fan" }
  ])("rejects invalid request %#", async body => {
    const res = await request(app)
      .post("/chat")
      .send(body)
      .expect(400);

    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});