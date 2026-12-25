import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";

import type { MatchSnapshot } from "./MatchScore";
import type {
  BallEvent,
  CommentaryEvent
} from "./match-stream";

type Props = {
  match: MatchSnapshot;
  balls: BallEvent[];
  lines: CommentaryEvent[];
  sync: { through: number } | null;
};

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
});

function outcome(b: BallEvent) {
  if (b.wicket) return "W";

  if (b.extraType === "noBall") {
    return b.batRuns ? `Nb+${b.batRuns}` : "Nb";
  }

  if (b.extraType === "wide") return "Wd";
  if (b.extraType === "bye") return "B";
  if (b.extraType === "legBye") return "Lb";

  return String(b.batRuns);
}

export function CommentaryFeed({
  match,
  balls,
  lines,
  sync
}: Props) {
  const [past, setPast] = useState<BallEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);

  const first = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!sync) return;

    const controller = new AbortController();

    const { through } = sync;
    const since = Math.max(0, through - 12);

    async function load() {
      const res = await fetch(
        `/api/matches/${match.id}/balls?since=${since}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000)
          ])
        }
      );

      if (!res.ok) {
        throw new Error("Commentary unavailable");
      }

      const data: {
        balls: BallEvent[];
      } = await res.json();

      if (!Array.isArray(data.balls)) {
        throw new Error("Invalid history");
      }

      if (!controller.signal.aborted) {
        setPast(
          data.balls.filter(b => b.seq <= through)
        );

        setFailed(false);
      }
    }

    load().catch(() => {
      if (!controller.signal.aborted) {
        setFailed(true);
      }
    });

    return () => controller.abort();
  }, [match.id, sync, attempt]);

  const recent = new Map<number, BallEvent>();

  for (const b of [
    ...(past ?? []),
    ...balls.slice(-12)
  ]) {
    if (b.cycleId !== match.cycleId) continue;

    const commentary =
      b.commentary ??
      recent.get(b.seq)?.commentary ??
      null;

   const commentarySource =
  b.commentarySource ??
  recent.get(b.seq)?.commentarySource;

recent.set(b.seq, {
  ...b,
  commentary,
  commentarySource
});
  }

  const rows = [...recent.values()]
    .sort((a, b) => b.seq - a.seq)
    .slice(0, 12);

  const newest = rows[0];

  useLayoutEffect(() => {
    if (
      !first.current ||
      !newest?.live ||
      document.hidden ||
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches
    ) {
      return;
    }

    const animation = first.current.animate(
      [
        {
          opacity: 0.35,
          transform: "translateY(-6px)"
        },
        {
          opacity: 1,
          transform: "translateY(0)"
        }
      ],
      {
        duration: 240,
        easing: "ease-out"
      }
    );

    return () => animation.cancel();
  }, [newest?.seq, newest?.live]);

  return (
    <section
      aria-label="Commentary"
      className="bg-surface px-4 py-5 sm:px-8"
    >
      <h2 className="font-heading text-xl font-bold">
        Commentary
      </h2>

      <p className="mb-4 mt-1 text-sm text-muted">
        Last 12 deliveries · Local time
      </p>

      {failed && (
        <button
          type="button"
          className="min-h-11 text-accent underline"
          onClick={() => retry(n => n + 1)}
        >
          Retry commentary history
        </button>
      )}

      {!rows.length && !failed && (
        <p role="status">
          {past
            ? "Waiting for the first ball…"
            : "Loading commentary…"}
        </p>
      )}

      <ol>
        {rows.map((b, index) => {
          const line = lines.find(
            c => c.seq === b.seq
          );

          const source = line?.source ?? b.commentarySource;

          const total = b.batRuns + b.extras;

          const summary = b.wicket
            ? "Wicket"
            : total === 0
              ? "Dot ball"
              : `${total} ${total === 1 ? "run" : "runs"}`;

          const colour = b.wicket
            ? "bg-primary text-white"
            : b.batRuns === 6
              ? "bg-secondary text-black"
              : b.batRuns === 4
                ? "bg-accent text-black"
                : "border border-line";

          return (
            <li
              key={b.seq}
              data-comment={b.seq}
              ref={index === 0 ? first : null}
              className="flex gap-3 border-t border-line py-4 sm:gap-5"
            >
              <span
                className={`grid h-10 min-w-10 place-items-center px-1 text-sm font-bold ${colour}`}
              >
                {outcome(b)}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-x-3 text-sm text-muted">
                  <span>
                    Innings {b.innings} · Over {b.over}
                  </span>

                  <time
                    dateTime={b.createdAt}
                    className="tabular-nums"
                  >
                    {clock.format(new Date(b.createdAt))}
                  </time>
{source === "cache" && (
  <span className="text-accent">
    AI template
  </span>
)}

{(source === "gemini" || source === "groq") && (
  <span className="text-accent">
    AI
  </span>
)}
                </div>

                <p className="mt-1 break-words">
                  {line?.commentary ??
                    b.commentary ??
                    summary}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}