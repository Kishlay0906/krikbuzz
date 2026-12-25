import type { ChatMessage, ChatPage } from "./chat-api";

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
    const time = Date.parse(a.createdAt) - Date.parse(b.createdAt);

    if (time !== 0) return time;

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function createChatFeed(matchId: string) {
  let messages: readonly ChatMessage[] = [];

  const listeners = new Set<() => void>();

  let capacity = LIVE_LIMIT;
  let more = false;

  function update(next: ChatMessage[], older: boolean) {
    more = older || next.length > capacity;

    messages = next.slice(-capacity);

    for (const listener of listeners) {
      listener();
    }
  }

  function addPage(page: ChatPage, before?: string) {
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
    addPage,
    hasOlder: () => more,
    subscribe,
    getSnapshot: () => messages
  };
}

export type ChatFeed = ReturnType<typeof createChatFeed>;