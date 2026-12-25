import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "./AuthProvider";
import {
  buckets,
  getMyPrediction,
  submitPrediction,
  PredictionError,
  type PredictionState
} from "./prediction-api";
import type { MatchSnapshot } from "./MatchScore";
import type { BallEvent, FeedState } from "./match-stream";

type Props = {
  match: MatchSnapshot;
  last?: BallEvent;
  feed: FeedState;
};

export function PredictionPanel({ match, last, feed }: Props) {
  const { user, status, refresh } = useAuth();

  const started =
    last?.cycleId === match.cycleId &&
    last.innings === match.innings
      ? last.over
      : Math.ceil(match.legalBalls / 6);

  function content() {
    if (status === "checking") {
      return <p role="status">Checking session…</p>;
    }

    if (status === "unavailable") {
      return (
        <button
          type="button"
          className="min-h-11 underline"
          onClick={() => void refresh()}
        >
          Retry session check
        </button>
      );
    }

    if (!user) {
      return (
        <Link to="/login" className="match-link">
          Log in to predict <span>→</span>
        </Link>
      );
    }

    if (match.status === "completed") {
      return <p>Predictions reopen next match.</p>;
    }

    if (feed !== "Connected") {
      return (
        <p role="status">Waiting for live scores…</p>
      );
    }
return (
  <PredictionRound
    key={[user.id, match.id, match.cycleId].join(":")}
    round={match.innings + ":" + started}
    matchId={match.id}
  />
);
  }

  return (
    <section
      className="prediction-panel"
      aria-labelledby="pick-title"
    >
      <div>
        <p className="eyebrow">Predictions</p>

        <h2
          id="pick-title"
          className="my-2 font-heading text-2xl font-bold"
        >
          Call the next over
        </h2>

        <p className="text-sm text-muted">
          10 pts for the right range · 3 for a neighbouring range
        </p>
      </div>

      {content()}
    </section>
  );
}

function PredictionRound({
  matchId,
  round
}: {
  matchId: string;
  round: string;
}) {
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(
      () => setNotice(""),
      6000
    );

    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <div className="min-w-0">
      <Picker
        key={round}
        matchId={matchId}
        notify={setNotice}
      />

      <p
        role="status"
        className="mt-2 text-sm text-accent empty:hidden"
      >
        {notice}
      </p>
    </div>
  );
}

function Picker({
  matchId,
  notify
}: {
  matchId: string;
  notify: (text: string) => void;
}) {
  const { refresh } = useAuth();

  const [state, setState] =
    useState<PredictionState | null>(null);

  const [draft, setDraft] =
    useState<(typeof buckets)[number] | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);

  const sending = useRef(false);

  useEffect(() => {
    let active = true;

    getMyPrediction(matchId)
      .then(data => {
        if (active) setState(data);
      })
      .catch(error => {
        if (!active) return;

        setFailed(true);

        if (
          error instanceof PredictionError &&
          error.status === 401
        ) {
          void refresh();
        }
      });

    return () => {
      active = false;
    };
  }, [matchId, attempt, refresh]);

  function recheck(message: string) {
    notify(message);
    setDraft(null);
    setState(null);
    setFailed(false);
    setAttempt(n => n + 1);
  }

  const target = state?.window;

  async function lock() {
    if (
      !state ||
      !target ||
      target.bucket ||
      !draft ||
      sending.current
    ) {
      return;
    }

    sending.current = true;
    setPending(true);
    notify("");

    try {
      const saved = await submitPrediction(matchId, {
        innings: target.innings,
        over: target.over,
        bucket: draft
      });

      if (saved.cycleId !== state.cycleId) {
        recheck("The demo restarted. Check your latest pick.");
        return;
      }

      notify(
        `Over ${target.over} · ${saved.bucket} runs confirmed.`
      );

      setState({
        ...state,
        window: {
          ...target,
          bucket: saved.bucket
        }
      });
    } catch (error) {
      const code =
        error instanceof PredictionError
          ? error.code
          : "";

      if (
        error instanceof PredictionError &&
        error.status === 401
      ) {
        void refresh();
        recheck("Your session changed.");
      } else if (code === "PREDICTION_LOCKED") {
        recheck(
          `Over ${target.over} closed before your pick arrived.`
        );
      } else if (code === "DUPLICATE_PREDICTION") {
        recheck(
          `You already picked for over ${target.over}.`
        );
      } else {
        recheck(
          "The submission response failed. Checking your saved pick."
        );
      }
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  if (failed) {
    return (
      <button
        type="button"
        className="min-h-11 text-left text-accent underline"
        onClick={() => recheck("")}
      >
        Couldn’t load predictions. Retry
      </button>
    );
  }

  if (!state) {
    return (
      <p role="status">Checking the next over…</p>
    );
  }

  if (!target) {
    return (
      <p role="status">
        No over is open for predictions.
      </p>
    );
  }

  const locked = target.bucket !== null;
  const selected = target.bucket ?? draft;

  return (
    <div className="min-w-0">
      <fieldset
        disabled={pending || locked}
        className="min-w-0"
      >
        <legend className="mb-3 font-bold">
          Innings {target.innings} · Over {target.over}
        </legend>

        <div className="grid grid-cols-3 gap-2">
          {buckets.map(bucket => (
            <label className="run-choice" key={bucket}>
              <input
                className="sr-only"
                type="radio"
                name="runs"
                value={bucket}
                checked={selected === bucket}
                onChange={() => {
                  setDraft(bucket);
                  notify("");
                }}
              />

              <strong>
                {bucket.replace("-", "–")}
              </strong>

              <span className="text-sm">runs</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div
        role="status"
        className="mt-3 text-accent"
      >
        {locked && (
          <p className="flex min-h-12 items-center gap-2 border-l-2 border-secondary bg-primary/15 px-3 font-bold">
            <span aria-hidden="true">✓</span>

            Locked · {target.bucket?.replace("-", "–")} runs
          </p>
        )}
      </div>

      {!locked && (
        <button
          type="button"
          onClick={lock}
          disabled={!draft || pending}
          className="match-link w-full cursor-pointer justify-center disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && (
            <span
              aria-hidden="true"
              className="size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
            />
          )}

          {pending ? "Locking…" : "Lock prediction"}
        </button>
      )}
    </div>
  );
}