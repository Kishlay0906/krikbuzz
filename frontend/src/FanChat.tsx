import { ChatComposer } from "./ChatComposer";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore
} from "react";
import { Link } from "react-router";
import { useAuth } from "./AuthProvider";

import type { ChatFeed } from "./chat-feed";
import type { FeedState } from "./match-stream";

const clock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit"
});

export function FanChat({ chat, feed, sync }: {
  chat: ChatFeed;
  feed: FeedState;
  sync: { through: number } | null;
}) {
  const { user, status } = useAuth();

  const messages = useSyncExternalStore(
    chat.subscribe,
    chat.getSnapshot
  );

  const [phase, setPhase] = useState<
    "loading" | "ready" | "error"
  >("loading");

  const [request, setRequest] = useState<{
    sync: typeof sync;
    before?: string;
  }>({ sync });

  const [away, setAway] = useState(false);

  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  const anchor = useRef<{
    row: HTMLElement;
    top: number;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const before =
      request.sync === sync ? request.before : undefined;

    setPhase("loading");

    chat.readPage(before, controller.signal)
      .then(page => {
        if (controller.signal.aborted) return;

        const view = box.current;
        const row = view?.querySelector("li");

        if (before && row && view) {
          anchor.current = {
            row,
            top: row.offsetTop - view.scrollTop
          };
        }

        chat.addPage(page, before);

        setPhase("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPhase("error");
        }
      });

    return () => controller.abort();
  }, [chat, request, sync]);

  useLayoutEffect(() => {
    const view = box.current;

    if (!view) return;

    const mark = anchor.current;

    if (mark && view.contains(mark.row)) {
      view.scrollTop = mark.row.offsetTop - mark.top;
    } else if (follow.current) {
      view.scrollTop = view.scrollHeight;

      const id = chat.lastLiveId();

      if (
        id &&
        id === messages.at(-1)?.id &&
        !document.hidden &&
        !window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches
      ) {
        view.querySelector("li:last-child")?.animate(
          [
            {
              opacity: 0.35,
              transform: "translateY(6px)"
            },
            {
              opacity: 1,
              transform: "translateY(0)"
            }
          ],
          {
            duration: 220,
            easing: "ease-out"
          }
        );
      }
    }

    anchor.current = null;
  }, [chat, messages]);


  function trackScroll() {
    const view = box.current;

    if (!view) return;

    follow.current =
      view.scrollHeight -
        view.clientHeight -
        view.scrollTop <
      32;

    setAway(!follow.current);
  }

  return (
    <section
      aria-labelledby="chat-title"
      className="border-y border-line bg-surface px-4 py-5 sm:px-8"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="chat-title"
          className="font-heading text-2xl font-bold"
        >
          Fan chat
        </h2>

        <span className="flex items-center gap-2 text-sm text-muted">
          <span
            className={`size-2 rounded-full ${
              feed === "Connected"
                ? "bg-secondary"
                : "bg-muted"
            }`}
          />

          {feed === "Connected" ? "Live" : feed}
        </span>
      </div>

      <div className="flex min-h-11 items-center justify-between gap-2 border-t border-line text-sm">
        {phase === "loading" && (
          <p role="status">Loading chat…</p>
        )}

        {phase === "error" && (
          <button
            type="button"
            className="min-h-11 text-accent underline"
            onClick={() => {
              setPhase("loading");
              setRequest({ ...request });
            }}
          >
            Couldn’t load chat. Retry
          </button>
        )}

        {phase === "ready" && chat.hasOlder() && (
          <button
            type="button"
            className="min-h-11 cursor-pointer font-bold text-accent hover:underline"
            onClick={() => {
              setPhase("loading");

              setRequest({
  sync,
  before: messages[0]?.id
});
            }}
          >
            Load earlier messages
          </button>
        )}

        {away && (
          <button
            type="button"
            className="ml-auto min-h-11 cursor-pointer font-bold text-accent"
            onClick={() => {
              if (box.current) {
                box.current.scrollTop =
                  box.current.scrollHeight;
              }

              trackScroll();
            }}
          >
            Latest ↓
          </button>
        )}
      </div>

      <div
        ref={box}
        onScroll={trackScroll}
        role="region"
        aria-label="Fan messages"
        tabIndex={0}
        className="relative max-h-80 overflow-y-auto overscroll-contain pr-2 [overflow-anchor:none]"
      >
        {phase === "ready" && !messages.length && (
          <p className="pb-5 text-muted">
            No messages yet. Start the conversation.
          </p>
        )}

        <ol className="space-y-2">
          {messages.map(m => {
            const me = m.user.id === user?.id;

            const initials = m.user.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map(word => Array.from(word)[0])
              .join("")
              .toUpperCase();

            return (
              <li
                key={m.id}
                className={`flex gap-3 border-l-2 p-3 ${
                  me
                    ? "border-primary bg-primary/15"
                    : "border-transparent bg-white/[0.03]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold ${
                    me
                      ? "bg-primary text-white"
                      : "bg-accent text-black"
                  }`}
                >
                  {initials}
                </span>

                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <strong>
                      <bdi>{m.user.name}</bdi>
                      {me && " (You)"}
                    </strong>

                    <time
                      className="text-sm text-muted"
                      dateTime={m.createdAt}
                    >
                      {clock.format(new Date(m.createdAt))}
                    </time>
                  </div>

                  <p
                    dir="auto"
                    className="mt-1 whitespace-pre-wrap"
                  >
                    {m.text}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
{user && <ChatComposer key={user.id} chat={chat} />}
      {!user && status === "ready" && (
        <Link
          to="/login"
          className="mt-4 inline-flex min-h-11 items-center font-bold text-accent underline"
        >
          Log in to join the chat
        </Link>
      )}
    </section>
  );
}