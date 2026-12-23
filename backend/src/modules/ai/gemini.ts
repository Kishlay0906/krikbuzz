import { z } from "zod";
import { env } from "../../config/env.js";

const endpoint =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

const model = "gemini-3.5-flash-lite";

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

export async function geminiText(
  input: string,
  timeoutMs = 10_000
) {
  const key = env.GEMINI_API_KEY?.trim();

  if (!key) {
    throw new Error("GEMINI_API_KEY is missing");
  }

  const response = await fetch(endpoint, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
      "Api-Revision": "2026-05-20"
    },

    body: JSON.stringify({
      model,
      input,
      store: false
    }),

    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!response.ok) {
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