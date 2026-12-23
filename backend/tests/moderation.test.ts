import express from "express";
import request from "supertest";

import {
  afterEach,
  expect,
  it,
  vi
} from "vitest";

import { errorHandler } from "../src/middleware/error-handler.js";
import { moderateChat } from "../src/modules/chat/moderation.js";

vi.mock("../src/config/env.js", () => ({
  env: {
    GEMINI_API_KEY: "test-only"
  }
}));

const app = express();

const save = vi.fn();

app.post(
  "/chat",
  express.json(),
  moderateChat,
  (_req, res) => {
    save();
    res.sendStatus(204);
  }
);

app.use(errorHandler);

afterEach(() => {
  vi.restoreAllMocks();
  save.mockClear();
});

function reply(text: string) {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({
      status: "completed",
      steps: [
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text
            }
          ]
        }
      ]
    })
  );
}

const send = () =>
  request(app)
    .post("/chat")
    .send({
      text: "What a shot!"
    });

it("passes an approved message once", async () => {
  reply('{"decision":"allow"}');

  await send().expect(204);

  expect(save).toHaveBeenCalledTimes(1);
});

it("rejects blocked content with 422", async () => {
  reply('{"decision":"block"}');

  const res = await send().expect(422);

  expect(res.body.error.code).toBe("CHAT_BLOCKED");

  expect(save).not.toHaveBeenCalled();
});

it.each([
  "bad JSON",
  "{}",
  '{"decision":"maybe"}',
  '{"decision":"allow","extra":1}'
])(
  "keeps invalid verdict %# private",
  async text => {
    reply(text);

    await send().expect(503);

    expect(save).not.toHaveBeenCalled();
  }
);

it("keeps messages private on timeout", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
    new Error("Timeout")
  );

  const res = await send().expect(503);

  expect(res.body.error.code).toBe(
    "MODERATION_UNAVAILABLE"
  );

  expect(save).not.toHaveBeenCalled();
});