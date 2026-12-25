import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";

import { useAuth } from "./AuthProvider";

import {
  getLeaderboard,
  type Standing,
  type Leaderboard as Board
} from "./prediction-api";

type Props = {
  matchId: string;
  cycleId: number;
  live: Board | null;
  sync: { through: number } | null;
};

const badges: Record<number, string> = {
  1: "bg-primary text-white",
  2: "bg-accent text-black",
  3: "border border-secondary text-accent"
};

export function Leaderboard({
  matchId,
  cycleId,
  live,
  sync
}: Props) {
  const { user } = useAuth();

  const [rows, setRows] = useState<Standing[]>([]);

  const [status, setStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");

  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);

 const version = useRef(0);

const body = useRef<HTMLTableSectionElement>(null);

const positions = useRef(new Map<string, number>());

useLayoutEffect(() => {
  if (
    !live ||
    live.matchId !== matchId ||
    live.cycleId !== cycleId
  ) {
    return;
  }

  version.current++;

  setRows(live.leaderboard);
  setStatus("ready");
}, [live, matchId, cycleId]);

useLayoutEffect(() => {
  const next = new Map<string, number>();

  const motion =
    !document.hidden &&
    !window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

  for (const row of Array.from(body.current?.rows ?? [])) {
    const id = row.dataset.fan;

    if (!id) continue;

    const top = row.offsetTop;
    const before = positions.current.get(id);

    next.set(id, top);

    if (
      motion &&
      before !== undefined &&
      before !== top
    ) {
      const dy = Math.max(
        -80,
        Math.min(80, before - top)
      );

      row.animate(
        [
          {
            transform: `translateY(${dy}px)`,
            opacity: 0.4
          },
          {
            transform: "translateY(0)",
            opacity: 1
          }
        ],
        {
          duration: 320,
          easing: "ease-out"
        }
      );
    }
  }

  positions.current = next;
}, [rows, expanded]);

useEffect(() => {
  const request = ++version.current;

  let active = true;

  async function load() {
    const data = await getLeaderboard(matchId);

    if (!active || request !== version.current) {
      return;
    }

    if (data.cycleId !== cycleId) {
      setRows([]);
      setStatus("error");
      return;
    }

    setRows(data.leaderboard);
    setStatus("ready");
  }

  load().catch(() => {
    if (
      active &&
      request === version.current
    ) {
      setStatus("error");
    }
  });

  return () => {
    active = false;
  };
}, [matchId, cycleId, attempt, sync]);
  const mine = rows.find(
    row => row.userId === user?.id
  );

  const visible = expanded
    ? rows
    : rows.slice(0, 5);

  return (
    <section
      aria-labelledby="ranks-title"
      className="bg-surface px-4 py-5 sm:px-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2
          id="ranks-title"
          className="font-heading text-2xl font-bold"
        >
          Leaderboard
        </h2>

        <button
          type="button"
          disabled={status === "loading"}
          className="min-h-11 cursor-pointer text-sm font-bold text-accent hover:underline disabled:opacity-60"
          onClick={() => {
            setStatus("loading");
            setAttempt(n => n + 1);
          }}
        >
          {status === "error" ? "Retry" : "Refresh"}
        </button>
      </div>

      <div role="status" className="text-sm text-muted">
        {status === "loading" && (
          <p>Loading rankings…</p>
        )}

        {status === "error" && (
          <p>Couldn’t refresh rankings. Try again.</p>
        )}

        {status === "ready" && !rows.length && (
          <p>
            Rankings appear once the first predictions are scored.
          </p>
        )}

        {mine && (
          <p className="font-bold text-accent">
            Your rank #{mine.rank} · {mine.points} pts
          </p>
        )}
      </div>

      {rows.length > 0 && (
        <table
          id="standings"
          aria-labelledby="ranks-title"
          className="mt-4 w-full table-fixed text-left tabular-nums"
        >
          <thead className="text-sm text-muted">
            <tr>
              <th
                scope="col"
                className="w-14 pb-2 text-center"
              >
                Rank
              </th>

              <th scope="col" className="pb-2 pl-3">
                Fan
              </th>

              <th
                scope="col"
                className="w-16 pr-2 pb-2 text-right"
              >
                Points
              </th>
            </tr>
          </thead>

          <tbody ref={body}>
            {visible.map(row => {
              const me = row.userId === user?.id;

              return (
                <tr
  data-fan={row.userId}
  key={row.userId}
  className={`border-t border-line ${
    me ? "bg-primary/20" : ""
  }`}
>
                  <td className="py-3 text-center">
                    <span
                      className={`inline-block min-w-8 -skew-x-12 font-bold ${
                        badges[row.rank] ?? "text-muted"
                      }`}
                    >
                      <span className="block skew-x-12">
                        {row.rank}
                      </span>
                    </span>
                  </td>

                  <th
                    scope="row"
                    className="py-3 pl-3 [overflow-wrap:anywhere]"
                  >
                    <bdi>{row.name}</bdi>

                    {me && (
                      <span className="ml-2 text-sm text-accent">
                        (You)
                      </span>
                    )}
                  </th>

                  <td className="pr-2 text-right text-xl font-bold">
                    {row.points}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {rows.length > 5 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="standings"
          className="min-h-11 w-full cursor-pointer border-t border-line text-sm font-bold text-accent hover:underline"
          onClick={() => setExpanded(value => !value)}
        >
          {expanded
            ? "Show top five"
            : `Show all ${rows.length} fans`}
        </button>
      )}
    </section>
  );
}