import { z } from "zod";

export const ASK_MAX_LENGTH = 500;

export const askSchema = z.strictObject({
  question: z.string()
    .trim()
    .regex(
      /[\p{L}\p{N}]/u,
      "Include at least one letter or number"
    )
    .refine(
      value =>
        !value.includes("\0") &&
        !/\p{Cs}/u.test(value),
      "Question contains invalid characters"
    )
    .refine(
      value =>
        Array.from(value).length <= ASK_MAX_LENGTH,
      `Question cannot exceed ${ASK_MAX_LENGTH} characters`
    )
    .transform(value => value.replace(/\s+/gu, " "))
});

export type AskInput = z.infer<typeof askSchema>;