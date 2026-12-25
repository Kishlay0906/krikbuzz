import { useVoiceQuestion } from "./useVoiceQuestion";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "./AuthProvider";
import { AnswerHistory, type MatchAnswer } from "./AnswerHistory";

import {
  ASK_MAX_LENGTH,
  AskError,
  askMatch,
  askValidationError
} from "./ask-api";

import type { MatchSnapshot } from "./MatchScore";

type Props = {
  match: MatchSnapshot;
};

type PickQuestion = [label: string, question: string];

function suggestions(match: MatchSnapshot): PickQuestion[] {
  const top: PickQuestion = [
    "Top scorer",
    "Who has scored the most runs?"
  ];

  const boundaries: PickQuestion = [
    "Boundaries",
    "How many boundaries have been hit in this match?"
  ];

  if (match.status === "scheduled") {
    return [];
  }

  if (match.status === "completed") {
    return [
      ["Result", "Who won this match?"],
      top,
      boundaries
    ];
  }

  if (match.innings === 2 && match.target !== null) {
    return [
      ["Runs needed", "How many runs are needed to win?"],
      ["Target", "What is the target?"],
      top
    ];
  }

  if (match.legalBalls === 0) {
    return [boundaries];
  }

  return [
    top,
    ["Run rate", "What is the current run rate?"],
    boundaries
  ];
}

export function AskPanel({ match }: Props) {
  const { user, status, refresh } = useAuth();

  return (
    <section aria-labelledby="ask-title" className="panel">
      <h2
        id="ask-title"
        className="font-heading text-2xl font-bold"
      >
        Ask the match
      </h2>

      <p className="mt-2 text-muted">
        Ask about runs, wickets or players in this match.
      </p>

      {user ? (
        <QuestionForm key={user.id} match={match} />
      ) : status === "checking" ? (
        <p role="status" className="mt-4">
          Checking your session…
        </p>
      ) : status === "unavailable" ? (
        <button
          className="mt-4 min-h-11 underline"
          onClick={() => void refresh()}
        >
          Retry session check
        </button>
      ) : (
        <Link
          className="mt-4 inline-flex min-h-11 items-center font-bold text-accent underline"
          to="/login"
        >
          Log in to ask a question
        </Link>
      )}
    </section>
  );
}

function QuestionForm({ match }: Props) {
  const picks = suggestions(match);

  const [draft, setDraft] = useState("");
  const [history, setHistory] = useState<MatchAnswer[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);

  const nextId = useRef(0);
  const active = useRef<AbortController | null>(null);
  const retryAt = useRef(0);

  const invalid = askValidationError(draft);
  const cooling = seconds > 0;
    const voice = useVoiceQuestion(text => {
    setDraft(previous =>
      [previous.trim(), text].filter(Boolean).join(" ")
    );
  }, setError);

  const blocked = pending || cooling || voice.listening;

  useEffect(() => {
    return () => {
      active.current?.abort();
    };
  }, []);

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

  const feedback = cooling
    ? "Question limit reached. You can keep typing while you wait."
    : error || (draft && invalid);

  async function submit(pick?: string) {
    const question = pick ?? draft.trim();

        if (
      active.current ||
      blocked ||
      askValidationError(question)
    ) {
      return;
    }

    const controller = new AbortController();

    active.current = controller;

    setPending(true);
    setError("");

    try {
      const answer = await askMatch(
        match.id,
        question,
        controller.signal
      );

      if (controller.signal.aborted) return;

      const entry: MatchAnswer = {
        id: ++nextId.current,
        question,
        answer,
        receivedAt: new Date().toISOString()
      };

      setHistory(previous =>
        [entry, ...previous].slice(0, 5)
      );

      if (pick === undefined) {
        setDraft("");
      }
    } catch (err) {
      if (controller.signal.aborted) return;

      if (!(err instanceof AskError)) {
        setError(
          "Could not get an answer. Please try again."
        );
      } else if (
        err.status === 429 &&
        err.retryAfter > 0
      ) {
        retryAt.current =
          Date.now() + err.retryAfter * 1000;

        setSeconds(err.retryAfter);
      } else if (err.status === 429) {
        setError(
          "Too many questions. Please try again shortly."
        );
      } else if (err.status === 503) {
        setError(
          "We couldn’t answer that right now. Try a quick question or ask again later."
        );
      } else if (err.status === 401) {
        setError(
          "Please log in again to ask a question."
        );
      } else {
        setError(err.message);
      }
    } finally {
      active.current = null;

      if (!controller.signal.aborted) {
        setPending(false);
      }
    }
  }

  return (
    <form
      className="mt-5"
      onSubmit={event => {
        event.preventDefault();
        void submit();
      }}
    >
      {picks.length > 0 && (
        <div
          role="group"
          aria-label="Quick questions"
          className="mb-4 flex flex-wrap gap-2"
        >
          {picks.map(([label, question]) => (
            <button
              key={question}
              type="button"
              title={question}
              disabled={blocked}
              onClick={() => void submit(question)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 border border-line bg-black/30 px-3 text-sm font-bold transition-colors hover:border-secondary hover:bg-primary/20 disabled:cursor-wait disabled:opacity-60"
            >
              {label}

              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="size-3 text-accent"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path d="M3 13 13 3M4 3h9v9" />
              </svg>
            </button>
          ))}
        </div>
      )}
            {voice.supported && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={pending || cooling}
            onClick={voice.toggle}
            className="inline-flex min-h-11 items-center gap-2 border border-line px-3 text-sm font-bold text-accent hover:border-secondary disabled:opacity-50"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className={
                voice.listening
                  ? "size-5 text-secondary motion-safe:animate-pulse"
                  : "size-5"
              }
            >
              <rect
                x="9"
                y="2"
                width="6"
                height="12"
                rx="3"
              />

              <path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6" />
            </svg>

            {voice.listening
              ? "Cancel dictation"
              : "Ask by voice"}
          </button>

          <span
            role="status"
            className="text-sm text-muted"
          >
            {voice.listening
              ? "Listening… Pause when you finish, then review your question."
              : "Your browser may process audio online. Press Ask to send the text."}
          </span>
        </div>
      )}

      <label
        htmlFor="ask-input"
        className="sr-only"
      >
        Your question
      </label>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id="ask-input"
          dir="auto"
          placeholder="Who has scored the most runs?"
          className="min-h-12 min-w-0 flex-1 border border-line bg-black/50 px-4 placeholder:text-muted focus:border-secondary"
          value={draft}
          readOnly={pending || voice.listening}
          aria-describedby="ask-count ask-error"
          aria-invalid={Boolean(draft && invalid)}
          onChange={event => {
            setDraft(event.target.value);
            setError("");
          }}
        />

        <button
          type="submit"
                    disabled={blocked || Boolean(invalid)}
          className="min-h-12 min-w-32 cursor-pointer bg-primary px-5 font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
        >
          {pending
            ? "Asking…"
            : cooling
              ? `Wait ${seconds}s`
              : "Ask →"}
        </button>
      </div>

      <div className="mt-2 flex justify-between gap-3 text-sm">
        <p
          id="ask-error"
          role="alert"
          className="text-accent"
        >
          {feedback}
        </p>

        <span
          id="ask-count"
          className="shrink-0 tabular-nums text-muted"
        >
          {Array.from(draft.trim()).length} / {ASK_MAX_LENGTH}
        </span>
      </div>

      <div role="status" aria-atomic="true">
        {pending && (
          <p className="mt-4 flex items-center gap-3 text-accent">
            <span
              aria-hidden="true"
              className="flex gap-1"
            >
              {[0, 1, 2].map(i => (
                <span
                  key={i}
                  className="h-5 w-1 rounded-t bg-secondary motion-safe:animate-pulse"
                  style={{
                    animationDelay: `${i * 160}ms`
                  }}
                />
              ))}
            </span>

            Checking the scorecard…
          </p>
        )}
      </div>

      <AnswerHistory entries={history} />
    </form>
  );
}