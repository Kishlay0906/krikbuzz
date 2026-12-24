import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";

import type { BallEvent, FeedState } from "./match-stream";
import type { MatchSnapshot } from "./MatchScore";

function marker(
  b: BallEvent
): [string | number, string, string] {
  if (b.wicket) {
    return ["W", "Wicket", "bg-primary text-white"];
  }

  const extra = "border border-accent/50 text-accent";

  const total = b.batRuns + b.extras;

  switch (b.extraType) {
    case "wide":
      return [
        total === 1 ? "Wd" : `${total}Wd`,
        `Wide, ${total} total`,
        extra
      ];

    case "noBall":
      return [
        b.batRuns ? `Nb+${b.batRuns}` : "Nb",
        `No-ball, ${total} total`,
        extra
      ];

    case "bye":
      return [`${total}B`, `Byes, ${total}`, extra];

    case "legBye":
      return [`${total}Lb`, `Leg byes, ${total}`, extra];
  }

  const colour =
    total === 6
      ? "bg-secondary text-black"
      : total === 4
        ? "bg-accent text-black"
        : "border border-line bg-white/5";

  return [
    total || "•",
    total ? `Runs, ${total}` : "Dot ball",
    colour
  ];
}

type Props = {
  match: MatchSnapshot;
  live: BallEvent[];
  feed: FeedState;
};

export function DeliveryTimeline({
  match,
  live,
  feed
}: Props) {
  const [start] = useState(match);

  const [history, setHistory] =
    useState<BallEvent[] | null>(null);

  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const latest = useRef<HTMLLIElement>(null);

  const lastUpdate = useRef({
    seq: match.lastSeq,
    at: 0
  });

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      let through = start.lastSeq;

      const past: BallEvent[] = [];

      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(8000)
      ]);

      while (through > 0) {
        const since = Math.max(0, through - 100);

        const res = await fetch(
          `/api/matches/${start.id}/balls?since=${since}`,
          { signal }
        );

        if (!res.ok) {
          throw new Error("History unavailable");
        }

        const { balls }: { balls: BallEvent[] } =
          await res.json();

        const batch = balls.filter(
          b =>
            b.seq <= through &&
            b.cycleId === start.cycleId
        );

        past.unshift(...batch);

        if (batch.length < 100) break;

        through = since;
      }

      if (!controller.signal.aborted) {
        setHistory(past);
      }
    }

    load().catch(() => {
      if (!controller.signal.aborted) {
        setFailed(true);
      }
    });

    return () => controller.abort();
  }, [start, attempt]);

  useLayoutEffect(() => {
    const now = performance.now();

    const previous = lastUpdate.current;

    lastUpdate.current = {
      seq: match.lastSeq,
      at: now
    };

    if (
      !latest.current ||
      match.lastSeq !== previous.seq + 1 ||
      now - previous.at < 500 ||
      feed !== "Connected" ||
      document.hidden ||
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches
    ) {
      return;
    }

    const animation = latest.current.animate(
      [
        {
          opacity: 0.35,
          transform: "translateY(6px) scale(0.8)"
        },
        {
          opacity: 1,
          transform: "translateY(0) scale(1)"
        }
      ],
      {
        duration: 250,
        easing: "ease-out"
      }
    );

    return () => animation.cancel();
  }, [match.lastSeq, feed]);

  const groups = new Map<string, BallEvent[]>();

  const incoming = live.filter(
    b => b.seq > start.lastSeq
  );

  for (const b of [...(history ?? []), ...incoming]) {
    if (b.cycleId !== match.cycleId) continue;

    const key = `Innings ${b.innings} · Over ${b.over}`;

    if (!groups.has(key)) {
      groups.set(key, []);
    }

    groups.get(key)?.push(b);
  }

  const waiting =
    !history && match.cycleId === start.cycleId;

  return (
    <section
      className="bg-surface px-4 py-5 sm:px-8"
      aria-label="Recent overs"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="eyebrow">Ball by ball</h2>

        {groups.size > 3 && (
          <button
            type="button"
            aria-expanded={expanded}
            className="min-h-11 text-sm font-bold text-accent"
            onClick={() => setExpanded(v => !v)}
          >
            {expanded ? "Recent overs" : "Earlier overs"}
          </button>
        )}
      </div>

      {waiting &&
        (failed ? (
          <button
            className="min-h-11 underline"
            type="button"
            onClick={() => {
              setFailed(false);
              setAttempt(n => n + 1);
            }}
          >
            Retry delivery history
          </button>
        ) : (
          <p role="status">Loading earlier balls…</p>
        ))}

      {!waiting && !groups.size && (
        <p>Waiting for the first ball…</p>
      )}

      {[...groups]
        .reverse()
        .slice(0, expanded ? groups.size : 3)
        .map(([name, balls]) => {
          const runs = balls.reduce(
            (sum, b) => sum + b.batRuns + b.extras,
            0
          );

          return (
            <div
              key={name}
              className="border-t border-line py-3"
            >
              <div className="flex items-center justify-between text-sm">
                <h3 className="font-bold">{name}</h3>

                {!waiting && (
                  <span className="text-muted">
                    {runs} {runs === 1 ? "run" : "runs"}
                  </span>
                )}
              </div>

              <ol
                className="mt-3 flex flex-wrap gap-2"
                aria-label={name}
              >
                {balls.map(b => {
                  const [label, description, colour] =
                    marker(b);

                  const newest = b.seq === match.lastSeq;

                  return (
                    <li
                      key={b.seq}
                      data-ball={b.seq}
                      title={description}
                      ref={
                        newest && b.seq > start.lastSeq
                          ? latest
                          : null
                      }
                      className={`grid size-9 place-items-center rounded-full text-sm font-bold ${colour} ${
                        newest
                          ? "ring-1 ring-accent ring-offset-2 ring-offset-surface"
                          : ""
                      }`}
                    >
                      <span aria-hidden="true">
                        {label}
                      </span>

                      <span className="sr-only">
                        {description}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
    </section>
  );
}