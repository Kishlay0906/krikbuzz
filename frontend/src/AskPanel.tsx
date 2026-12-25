import type { MatchSnapshot } from "./MatchScore";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "./AuthProvider";
import {
  ASK_MAX_LENGTH,
  AskError,
  askMatch,
  askValidationError
} from "./ask-api";

type Props = {
  match: MatchSnapshot;
};

type PickQuestion = [
  label: string,
  question: string
];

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

  const [reply, setReply] = useState<{
    question: string;
    answer: string;
  } | null>(null);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const active = useRef<AbortController | null>(null);

  const invalid = askValidationError(draft);

  useEffect(() => {
    return () => active.current?.abort();
  }, []);

  async function submit(pick?: string) {
  const question = pick ?? draft.trim();

  if (active.current || askValidationError(question)) {
    return;
  }

  const controller = new AbortController();

  active.current = controller;

  setPending(true);
  setError("");
  setReply(null);

  try {
    const answer = await askMatch(
      match.id,
      question,
      controller.signal
    );

    if (controller.signal.aborted) return;

    setReply({ question, answer });

    if (pick === undefined) {
      setDraft("");
    }
  } catch (err) {
    if (!controller.signal.aborted) {
      setError(
        err instanceof AskError
          ? err.message
          : "Please try again."
      );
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
        disabled={pending}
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
    
      <label htmlFor="ask-input" className="sr-only">
        Your question
      </label>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id="ask-input"
          dir="auto"
          placeholder="Who is the top scorer?"
          className="min-h-12 min-w-0 flex-1 border border-line bg-black/50 px-4 placeholder:text-muted focus:border-secondary"
          value={draft}
          readOnly={pending}
          aria-describedby="ask-count ask-error"
          aria-invalid={Boolean(draft && invalid)}
          onChange={event => {
            setDraft(event.target.value);
            setError("");
          }}
        />

        <button
          type="submit"
          disabled={pending || Boolean(invalid)}
          className="min-h-12 min-w-32 cursor-pointer bg-primary px-5 font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted"
        >
          {pending ? "Asking…" : "Ask →"}
        </button>
      </div>

      <div className="mt-2 flex justify-between gap-3 text-sm">
        <p
          id="ask-error"
          role="alert"
          className="text-accent"
        >
          {error || (draft && invalid)}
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

        {reply && (
          <div className="mt-4 border-l-2 border-secondary bg-black/30 p-4 [overflow-wrap:anywhere]">
            <p dir="auto" className="text-muted">
              {reply.question}
            </p>

            <p
              dir="auto"
              className="mt-2 text-xl font-bold"
            >
              {reply.answer}
            </p>
          </div>
        )}
      </div>
    </form>
  );
}