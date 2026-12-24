import { createUserRateLimit } from "../../middleware/user-rate-limit.js";

export function createChatRateLimit(clock?: () => number) {
  return createUserRateLimit(
    {
      limit: 5,
      windowMs: 10_000,
      code: "CHAT_RATE_LIMITED",
      message: "Too many chat messages."
    },
    clock
  );
}

export const chatRateLimit = createChatRateLimit();