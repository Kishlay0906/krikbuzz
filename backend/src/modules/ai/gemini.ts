import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { env } from "../../config/env.js";

const endpoint =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

const defaultModel = "gemini-3.5-flash-lite";

const replySchema = z.object({
  status: z.literal("completed"),
  steps: z.array(
    z.object({
      type: z.string(),
      content: z.array(
        z.object({
          type: z.string(),
          text: z.string().optional()
        })
      ).optional()
    })
  )
});

const blockedUntil = new Map<string, number>();

function quotaError() {
  return Object.assign(
    new Error("Gemini returned HTTP 429"),
    { status: 429 }
  );
}

function retryAt(header: string | null) {
  const now = Date.now();
  const value = header?.trim() ?? "";

  const time = /^\d+$/.test(value)
    ? now + Number(value) * 1000
    : Date.parse(value);

  return Number.isFinite(time) && time > now
    ? time
    : now + 30_000;
}

export async function geminiText(
  input: string,
  timeoutMs = 10_000,
  options?: {
  instruction: string;
  schema: Record<string, unknown>;
  model?: string;
}
) {
  const key = env.GEMINI_API_KEY?.trim();

  if (!key) {
    throw new Error("GEMINI_API_KEY is missing");
  }

    const model = options?.model ?? defaultModel;

if (Date.now() < (blockedUntil.get(model) ?? 0)) {
  throw quotaError();
}

  const signal = AbortSignal.timeout(timeoutMs);

  const request = () => fetch(endpoint, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
      "Api-Revision": "2026-05-20"
    },

    body: JSON.stringify({
      model,
      input,
      store: false,

      system_instruction: options?.instruction,

      response_format: options
        ? {
            type: "text",
            mime_type: "application/json",
            schema: options.schema
          }
        : undefined
    }),

    signal
  });

  let response = await request();

  if (response.status === 503) {
    const retryAfter = response.headers.get("Retry-After");

    const delay = retryAfter === null
      ? 800
      : Number(retryAfter) * 1000;

    if (delay >= 0 && delay <= 2000) {
      await response.body?.cancel();

      await wait(
        delay + Math.random() * 200,
        undefined,
        { signal }
      );

      response = await request();
    }
  }

    if (response.status === 429) {
    const until = retryAt(response.headers.get("Retry-After"));

blockedUntil.set(
  model,
  Math.max(blockedUntil.get(model) ?? 0, until)
);

    await response.body?.cancel();

    throw quotaError();
  }

  if (!response.ok) {
    await response.body?.cancel();

    throw new Error(
      `Gemini returned HTTP ${response.status}`
    );
  }

  const reply = replySchema.safeParse(
    await response.json()
  );

  if (!reply.success) {
    throw new Error("Unexpected Gemini response");
  }

  const text = reply.data.steps
    .filter(step => step.type === "model_output")
    .flatMap(step => step.content ?? [])
    .filter(part => part.type === "text")
    .map(part => part.text)
    .join("")
    .trim();

  if (!text) {
    throw new Error("Gemini returned no text");
  }

  return text;
}