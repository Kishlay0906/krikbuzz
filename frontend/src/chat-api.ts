export const CHAT_MAX_LENGTH = 500;

export type ChatMessage = {
  id: string;
  matchId: string;
  text: string;
  createdAt: string;

  user: {
    id: string;
    name: string;
  };
};

export type ChatPage = {
  messages: ChatMessage[];
  nextBefore: string | null;
};

export class ChatError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter: number;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter = 0
  ) {
    super(message);

    this.name = "ChatError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function isChatMessage(
  value: unknown,
  matchId: string
): value is ChatMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const m = value as Partial<ChatMessage>;

  return (
    m.matchId === matchId &&
    typeof m.id === "string" &&
    m.id.length > 0 &&
    typeof m.text === "string" &&
    typeof m.createdAt === "string" &&
    Number.isFinite(Date.parse(m.createdAt)) &&
    typeof m.user?.id === "string" &&
    typeof m.user.name === "string"
  );
}

export function chatValidationError(raw: string): string {
  const text = raw.trim();

  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(text)) {
    return "Enter a message.";
  }

  if (text.includes("\0") || /\p{Cs}/u.test(text)) {
    return "Invalid character.";
  }

  if (Array.from(text).length > CHAT_MAX_LENGTH) {
    return "Use 500 characters or fewer.";
  }

  return "";
}

async function request(
  matchId: string,
  query: string,
  text?: string
) {
  const path =
    `/api/matches/${encodeURIComponent(matchId)}/chat${query}`;

  const sending = text !== undefined;

  let res: Response;

  try {
    res = await fetch(path, {
      method: sending ? "POST" : "GET",

      credentials: "same-origin",

      headers: sending
        ? {
            "X-Krikbuzz": "1",
            "Content-Type": "application/json"
          }
        : {},

      body: sending
        ? JSON.stringify({ text })
        : undefined,

      signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new ChatError(
      0,
      "NETWORK_ERROR",
      sending
        ? "Delivery unconfirmed. Check chat before resending."
        : "Could not load chat. Please retry."
    );
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const error = data?.error;

    const seconds = Number(
      res.headers.get("Retry-After")
    );

    throw new ChatError(
      res.status,

      typeof error?.code === "string"
        ? error.code
        : "CHAT_ERROR",

      typeof error?.message === "string"
        ? error.message
        : "Chat request failed.",

      Number.isSafeInteger(seconds) && seconds > 0
        ? seconds
        : 0
    );
  }

  return data;
}

export async function getChatHistory(
  matchId: string,
  before?: string
): Promise<ChatPage> {
  const query = new URLSearchParams({
    limit: "30"
  });

  if (before) {
    query.set("before", before);
  }

  const data = await request(
    matchId,
    "?" + query.toString()
  );

  if (
    !Array.isArray(data?.messages) ||
    !data.messages.every(
      (m: unknown) => isChatMessage(m, matchId)
    ) ||
    (
      data.nextBefore !== null &&
      (
        typeof data.nextBefore !== "string" ||
        data.nextBefore !== data.messages[0]?.id
      )
    )
  ) {
    throw new ChatError(
      502,
      "INVALID_RESPONSE",
      "Invalid chat history."
    );
  }

  return data;
}

export async function sendChatMessage(
  matchId: string,
  raw: string
): Promise<ChatMessage> {
  const error = chatValidationError(raw);

  if (error) {
    throw new ChatError(
      400,
      "INVALID_MESSAGE",
      error
    );
  }

  const data = await request(
    matchId,
    "",
    raw.trim()
  );

  if (!isChatMessage(data?.message, matchId)) {
    throw new ChatError(
      502,
      "INVALID_RESPONSE",
      "Check chat before resending."
    );
  }

  return data.message;
}