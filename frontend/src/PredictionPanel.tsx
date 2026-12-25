import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "./AuthProvider";
import {
  buckets,
  getMyPrediction,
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
      <Picker
        key={[
          user.id,
          match.id,
          match.cycleId,
          match.innings,
          started
        ].join(":")}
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

function Picker({ matchId }: { matchId: string }) {
  const { refresh } = useAuth();

  const [state, setState] =
    useState<PredictionState | null>(null);

  const [draft, setDraft] =
    useState<(typeof buckets)[number] | null>(null);

  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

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

  if (failed) {
    return (
      <button
        type="button"
        className="min-h-11 text-left text-accent underline"
        onClick={() => {
          setFailed(false);
          setAttempt(n => n + 1);
        }}
      >
        Couldn’t load predictions. Retry
      </button>
    );
  }

  if (!state) {
    return <p role="status">Checking the next over…</p>;
  }

  const target = state.window;

  if (!target) {
    return (
      <p role="status">
        No over is open for predictions.
      </p>
    );
  }

  const selected = target.bucket ?? draft;

  return (
    <fieldset
      className="min-w-0"
      disabled={target.bucket !== null}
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
              onChange={() => setDraft(bucket)}
            />

            <strong>{bucket.replace("-", "–")}</strong>

            <span className="text-sm">runs</span>
          </label>
        ))}
      </div>

      <p role="status" className="mt-3 text-sm text-accent">
        {target.bucket
          ? `Saved pick · ${target.bucket} runs`
          : draft
            ? `Selected · ${draft} runs · Not submitted`
            : "Choose a run range."}
      </p>
    </fieldset>
  );
}