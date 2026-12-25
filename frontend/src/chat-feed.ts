import {
  getChatHistory,
  type ChatMessage,
  type ChatPage
} from "./chat-api";

const LIVE_LIMIT = 100;

export function mergeMessages(
  current: readonly ChatMessage[],
  incoming: readonly ChatMessage[]
): ChatMessage[] {
  const unique = new Map(current.map(m => [m.id, m]));

  for (const message of incoming) {
    unique.set(message.id, message);
  }

  return Array.from(unique.values()).sort((a, b) => {
    const time =
      Date.parse(a.createdAt) - Date.parse(b.createdAt);

    if (time !== 0) return time;

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function createChatFeed(matchId: string) {
  let messages: readonly ChatMessage[] = [];

  const listeners = new Set<() => void>();

  let capacity = LIVE_LIMIT;
  let more = false;
  let lastLiveId: string | undefined;

  function update(next: ChatMessage[], older: boolean) {
    more = older || next.length > capacity;

    messages = next.slice(-capacity);

    for (const listener of listeners) {
      listener();
    }
  }

  async function readPage(
    before: string | undefined,
    signal: AbortSignal
  ) {
    const oldest = messages[0]?.id;

    const page = await getChatHistory(matchId, before);

    if (before || !oldest) return page;

    let batch = page.messages;
    let cursor = page.nextBefore;

    while (
      cursor &&
      batch.length < capacity &&
      !batch.some(m => m.id === oldest)
    ) {
      signal.throwIfAborted();

      const older = await getChatHistory(matchId, cursor);

      if (older.nextBefore === cursor) {
        throw new Error("Repeated chat cursor");
      }

      batch = [...older.messages, ...batch];

      cursor = older.nextBefore;
    }

    const index = batch.findIndex(m => m.id === oldest);

    if (index > 0) {
      batch = batch.slice(index);
      cursor = oldest;
    }

    return {
      messages: batch,
      nextBefore: cursor
    };
  }

  function addPage(page: ChatPage, before?: string) {
    lastLiveId = undefined;

    const batch = page.messages.filter(
      m => m.matchId === matchId
    );

    if (before) capacity += batch.length;

    update(
      mergeMessages(messages, batch),
      page.nextBefore !== null
    );
  }

  function receive(message: ChatMessage) {
    if (message.matchId !== matchId) return;

    if (messages.some(m => m.id === message.id)) return;

    lastLiveId = message.id;

    update(mergeMessages(messages, [message]), more);
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  }

  return {
    matchId,
    receive,
    readPage,
    addPage,
    lastLiveId: () => lastLiveId,
    hasOlder: () => more,
    subscribe,
    getSnapshot: () => messages
  };
}

export type ChatFeed = ReturnType<typeof createChatFeed>;