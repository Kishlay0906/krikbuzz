import { useEffect, useState } from "react";

import type { MatchSnapshot } from "./MatchScore";

import {
  isSummary,
  type SummaryEvent
} from "./match-stream";

type Props = {
  cycle: number;
  match: MatchSnapshot;
  live: SummaryEvent[];
  sync: { through: number } | null;
};

export function InningsRecap({
  cycle,
  match,
  live,
  sync
}: Props) {
  const [saved, setSaved] = useState<SummaryEvent[]>([]);

  const [selected, select] = useState<number | null>(null);

  const [failed, setFailed] = useState(false);

  const [attempt, retry] = useState(0);

  const previous = cycle !== match.cycleId;

  const count =
    previous || match.status === "completed"
      ? 2
      : match.innings - 1;

  const innings = selected ?? count;

  useEffect(() => {
    if (!sync || !count) return;

    const controller = new AbortController();

    async function load() {
      const res = await fetch(
        `/api/matches/${match.id}/summaries?cycleId=${cycle}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000)
          ])
        }
      );

      if (!res.ok) {
        throw new Error("Recap unavailable");
      }

      const data: {
        summaries: SummaryEvent[];
      } = await res.json();

      if (!Array.isArray(data.summaries)) {
        throw new Error("Invalid recap");
      }

      if (!controller.signal.aborted) {
        setSaved(data.summaries.filter(isSummary));
        setFailed(false);
      }
    }

    load().catch(() => {
      if (!controller.signal.aborted) {
        setFailed(true);
      }
    });

    return () => controller.abort();
  }, [match.id, cycle, count, sync, attempt]);

  const recap = [...live, ...saved].find(
    s =>
      s.matchId === match.id &&
      s.cycleId === cycle &&
      s.innings === innings
  );

  if (!count) return null;

  return (
    <section
      aria-label="Innings highlights"
      className="panel"
    >
      <p className="eyebrow">
        {previous ? "Previous match" : "This match"}
        {" · "}#{cycle}
      </p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-2xl font-bold">
          Innings highlights
        </h2>

        <div className="flex gap-4">
          {[1, 2].slice(0, count).map(n => (
            <button
              key={n}
              type="button"
              aria-pressed={innings === n}
              onClick={() =>
                select(n === count ? null : n)
              }
              className="min-h-11 cursor-pointer border-b-2 border-transparent text-muted aria-pressed:border-secondary aria-pressed:text-ink"
            >
              {n === 1
                ? match.homeTeam
                : match.awayTeam}
            </button>
          ))}
        </div>
      </div>

      {recap ? (
        <>
          <p className="mt-2 text-sm text-accent">
            Innings {innings} ·{" "}
            {recap.source === "gemini" || recap.source === "groq"
  ? "AI recap"
  : "Scorecard recap"}
          </p>

          <ol className="mt-5 grid gap-5 md:grid-cols-3">
            {recap.highlights.map((line, i) => (
              <li
                key={i}
                className="border-t border-line pt-3"
              >
                <span className="eyebrow">
                  {
                    [
                      "Final score",
                      "Batting",
                      "Best over"
                    ][i]
                  }
                </span>

                <p className="mt-2 leading-relaxed">
                  {line}
                </p>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-4">
          <p role="status">
            {failed
              ? "Could not load highlights."
              : "Preparing highlights…"}
          </p>

          <button
            type="button"
            className="min-h-11 text-accent underline"
            onClick={() => retry(n => n + 1)}
          >
            Refresh
          </button>
        </div>
      )}
    </section>
  );
}