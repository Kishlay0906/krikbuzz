import { z } from "zod";


export async function groqJson(
  input: string,
  instruction: string,
  schema: Record<string, unknown>
): Promise<unknown> {
  const key = process.env.GROQ_API_KEY?.trim();

  if (!key) {
    throw new Error("Groq is not configured");
  }

  const res = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",

      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },

      signal: AbortSignal.timeout(4000),

      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        reasoning_effort: "low",
        max_completion_tokens: 512,

        messages: [
          {
            role: "system",
            content: instruction
          },
          {
            role: "user",
            content: input
          }
        ],

        response_format: {
          type: "json_schema",
          json_schema: {
            name: "result",
            strict: true,
            schema
          }
        }
      })
    }
  );

  if (!res.ok) {
    await res.body?.cancel();

    throw new Error(`Groq returned HTTP ${res.status}`);
  }

  const choice = z.object({
    finish_reason: z.literal("stop"),
    message: z.object({
      content: z.string()
    })
  });

  const data = z.object({
    choices: z.tuple([choice])
  }).parse(await res.json());

  return JSON.parse(data.choices[0].message.content);
}

let nextBackgroundCall = 0;
const calls: number[] = [];

export function reserveBackgroundCall() {
  const now = Date.now();

  if (
    !process.env.GROQ_API_KEY?.trim() ||
    now < nextBackgroundCall
  ) {
    return false;
  }

  while (
    calls.length &&
    now - calls[0]! >= 86_400_000
  ) {
    calls.shift();
  }

  if (calls.length >= 20) {
    return false;
  }

  calls.push(now);
  nextBackgroundCall = now + 60_000;

  return true;
}