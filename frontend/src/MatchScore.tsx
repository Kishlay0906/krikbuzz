
import { openMatchStream, type FeedState } from "./match-stream";
import { useEffect, useState } from "react";
import ball from "./ball-poster.webp";

export type MatchSnapshot = {
  id: string;
  homeTeam: string;
  awayTeam: string;
  battingSide: "home" | "away";
  status: "scheduled" | "live" | "completed";
  cycleId: number;
  lastSeq: number;
  innings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  oversPerInnings: number;
  runRate: number | null;
  target: number | null;
};

export function MatchScore() {
  const [match, setMatch] = useState<MatchSnapshot | null>(null);
  const [error, setError] = useState("");
  const [feed, setFeed] = useState<FeedState>("Connecting");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let disconnect: (() => void) | undefined;

    async function load() {
      const response = await fetch("/api/matches/demo", {
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(8000)
        ])
      });

      if (response.status === 404) {
        if (!controller.signal.aborted) {
          setError("Demo match not found.");
        }

        return;
      }

      if (!response.ok) {
        throw new Error("Score unavailable.");
      }

      const { match: data }: { match: MatchSnapshot } =
        await response.json();

      if (
        data?.id !== "demo" ||
        !Number.isInteger(data.lastSeq) ||
        !Number.isInteger(data.runs) ||
        !Number.isInteger(data.wickets) ||
        typeof data.overs !== "string" ||
        (data.runRate !== null && !Number.isFinite(data.runRate))
      ) {
        throw new Error("Invalid match response.");
      }

if (controller.signal.aborted) return;

setMatch(data);

disconnect = openMatchStream(
  data,
  setMatch,
  setFeed
);     
    }

    load().catch(() => {
      if (!controller.signal.aborted) {
        setError("Could not load the score. Please try again.");
      }
    });

    return () => {
  controller.abort();
  disconnect?.();
};
  }, [attempt]);

  if (error) {
    return (
      <section className="panel">
        <p role="alert">{error}</p>

        <button
          type="button"
          className="match-link mt-4 cursor-pointer"
          onClick={() => {
            setError("");
            setAttempt(n => n + 1);
          }}
        >
          Try again
        </button>
      </section>
    );
  }

  if (!match) {
    return (
      <p className="panel" role="status">
        Loading score…
      </p>
    );
  }

  const home = match.battingSide === "home";

  const batting = home ? match.homeTeam : match.awayTeam;

  const opponent = home ? match.awayTeam : match.homeTeam;

  const label =
    match.status === "live"
      ? `Innings ${match.innings}`
      : match.status;

  return (
    <section className="panel" aria-labelledby="score-title">
      <img
        src={ball}
        alt=""
        className="absolute top-1/2 -right-12 -z-10 w-56 -translate-y-1/2 opacity-25 sm:right-0 sm:w-72 sm:opacity-90 lg:right-10 lg:w-80"
      />

      <p className="eyebrow" data-seq={match.lastSeq}>
  Demo · {label} · <span role="status">{feed}</span>
</p>

      <h2 id="score-title" className="mt-3 text-xl font-bold">
        {batting}{" "}
        <span className="text-muted">vs {opponent}</span>
      </h2>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-4">
        <p className="score">
          <span className="sr-only">
            {batting}, {match.runs} runs for {match.wickets} wickets
          </span>

          <span aria-hidden="true">
            {match.runs}/{match.wickets}
          </span>
        </p>

        <p className="tabular-nums">
          {match.overs} of {match.oversPerInnings} overs
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-5 border-t border-line pt-4 tabular-nums">
        <p>
          Run rate{" "}
          <strong>
            {match.runRate?.toFixed(2) ?? "—"}
          </strong>
        </p>

        {match.target !== null && (
          <p>
            Target <strong>{match.target}</strong>
          </p>
        )}
      </div>
    </section>
  );
}