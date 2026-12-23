import { z } from "zod";

export const CHAT_MAX_LENGTH = 500;

export const chatSchema = z.strictObject({
  text: z.string()
    .trim()
    .regex(
      /[\p{L}\p{N}\p{P}\p{S}]/u,
      "Message cannot be blank"
    )
    .refine(
      text => !text.includes("\0") && !/\p{Cs}/u.test(text),
      "Message contains invalid characters"
    )
    .refine(
      text => Array.from(text).length <= CHAT_MAX_LENGTH,
      `Message cannot exceed ${CHAT_MAX_LENGTH} characters`
    )
});

export type ChatInput = z.infer<typeof chatSchema>;