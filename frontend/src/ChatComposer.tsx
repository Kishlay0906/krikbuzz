import { useEffect, useRef, useState } from "react";
import {
  CHAT_MAX_LENGTH,
  ChatError,
  chatValidationError,
  sendChatMessage
} from "./chat-api";
import type { ChatFeed } from "./chat-feed";

export function ChatComposer({ chat }: { chat: ChatFeed }) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);

  const retryAt = useRef(0);
  const busy = useRef(false);

  const cooling = seconds > 0;

  useEffect(() => {
    if (!cooling) return;

    function tick() {
      const left = Math.ceil(
        (retryAt.current - Date.now()) / 1000
      );

      setSeconds(Math.max(0, left));
    }

    const timer = window.setInterval(tick, 250);

    document.addEventListener("visibilitychange", tick);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [cooling]);

  const count = Array.from(draft.trim()).length;

  const invalid = chatValidationError(draft);

  const feedback = cooling
    ? "Chat limit reached. You can keep typing while you wait."
    : error || (draft ? invalid : "");

  async function send() {
    if (busy.current || invalid || cooling) return;

    busy.current = true;
    setSending(true);
    setError("");

    try {
      const message = await sendChatMessage(
        chat.matchId,
        draft
      );

      chat.receive(message);

      setDraft("");
    } catch (err) {
      if (!(err instanceof ChatError)) {
        setError("Check the chat before sending again.");
      } else if (err.code === "CHAT_RATE_LIMITED") {
        const delay = err.retryAfter || 10;

        retryAt.current = Date.now() + delay * 1000;

        setSeconds(delay);
      } else if (err.code === "CHAT_BLOCKED") {
        setError(
          "Message blocked. Please rephrase it and keep it respectful."
        );
      } else if (err.code === "MODERATION_UNAVAILABLE") {
        setError(
          "Moderation is temporarily unavailable. Your message was not sent. Try again later."
        );
      } else {
        setError(err.message);
      }
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return (
    <form
      className="mt-4 border-t border-line pt-4"
      onSubmit={event => {
        event.preventDefault();
        void send();
      }}
    >
      <label htmlFor="chat-draft" className="sr-only">
        Your message
      </label>

      <textarea
        id="chat-draft"
        rows={2}
        dir="auto"
        value={draft}
        readOnly={sending}
        aria-describedby="chat-help chat-count chat-error"
        aria-invalid={Boolean(draft && invalid)}
        placeholder="Share your take on the match…"
        className="block w-full resize-y border border-line bg-black/40 p-3 text-base placeholder:text-muted focus:border-secondary"
        onChange={event => {
          setDraft(event.target.value);
          setError("");
        }}
        onKeyDown={event => {
          if (
            event.key !== "Enter" ||
            event.shiftKey ||
            event.nativeEvent.isComposing
          ) {
            return;
          }

          event.preventDefault();

          if (!event.repeat) {
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="text-sm text-muted">
          <p id="chat-count" className="tabular-nums">
            {count} / {CHAT_MAX_LENGTH}
          </p>

          <p id="chat-help" className="hidden sm:block">
            Enter to send · Shift + Enter for a new line
          </p>
        </div>

        <button
          type="submit"
          disabled={sending || cooling || Boolean(invalid)}
          className="min-h-11 min-w-28 cursor-pointer bg-primary px-4 font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
        >
          {sending
            ? "Sending…"
            : cooling
              ? `Wait ${seconds}s`
              : "Send ↑"}
        </button>
      </div>

      <p
        id="chat-error"
        role="alert"
        className="mt-2 text-sm text-accent empty:hidden"
      >
        {feedback}
      </p>
    </form>
  );
}