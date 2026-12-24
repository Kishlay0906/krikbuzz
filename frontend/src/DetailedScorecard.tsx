import { useEffect, useState } from "react";
import type { MatchSnapshot } from "./MatchScore";
import type { FeedState } from "./match-stream";

type Player = {
  id: string;
  name: string;
  runs: number;
};

type Innings = {
  number: number;
  battingSide: "home" | "away";
  runs: number;
  wickets: number;
  overs: string;

  extras: {
    total: number;
    wide: number;
    noBall: number;
    bye: number;
    legBye: number;
  };

  batting: (Player & {
    balls: number;
    fours: number;
    sixes: number;
    out: boolean;
    strikeRate: number | null;
  })[];

  bowling: (Player & {
    overs: string;
    wickets: number;
    economy: number | null;
  })[];
};

type Card = {
  matchId: string;
  cycleId: number;
  lastSeq: number;
  currentInnings: number;
  status: string;
  strikerId: string | null;
  nonStrikerId: string | null;
  innings: Innings[];
};

type Props = {
  match: MatchSnapshot;
  feed: FeedState;
};

export function DetailedScorecard({ match, feed }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <section className="border-y border-line bg-surface px-4 sm:px-8">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full cursor-pointer items-center justify-between py-4"
      >
        <span className="font-heading text-xl font-bold">
          Full scorecard
        </span>

        <span
          aria-hidden="true"
          className="text-2xl text-secondary"
        >
          {open ? "−" : "+"}
        </span>
      </button>

      {open && (
        <Figures
          key={match.cycleId}
          match={match}
          feed={feed}
        />
      )}
    </section>
  );
}

function Figures({ match, feed }: Props) {
  const [card, setCard] = useState<Card | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, select] = useState<number | null>(null);

  const { id, cycleId, lastSeq } = match;

  const through = card?.lastSeq ?? -1;
  const behind = through < lastSeq;

  useEffect(() => {
    if (!behind || failed || feed !== "Connected") return;

    const controller = new AbortController();

    async function load() {
      const response = await fetch(
        `/api/matches/${id}/scorecard`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000)
          ])
        }
      );

      if (!response.ok) {
        throw new Error("Scorecard unavailable");
      }

      const {
        scorecard: next
      }: {
        scorecard: Card;
      } = await response.json();

      if (
        next?.matchId !== id ||
        next.cycleId !== cycleId ||
        !Number.isInteger(next.lastSeq) ||
        next.lastSeq <= through ||
        !Array.isArray(next.innings) ||
        !next.innings.length
      ) {
        throw new Error("Invalid scorecard");
      }

      if (!controller.signal.aborted) {
        setCard(next);
      }
    }

    const timer = window.setTimeout(() => {
      load().catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
        }
      });
    }, 150);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [id, cycleId, through, behind, failed, feed]);

  const row = card?.innings.find(
    i => i.number === (selected ?? card.currentInnings)
  );

  const team = (i: Innings) =>
    i.battingSide === "home"
      ? match.homeTeam
      : match.awayTeam;

  const active =
    card?.status === "live" &&
    row?.number === card.currentInnings;

  const table =
    "w-full text-right text-sm sm:text-base [&_tr]:border-b [&_tr]:border-line [&_th]:py-3 [&_td]:pl-2 [&_td]:whitespace-nowrap";

  return (
    <div className="pb-5 tabular-nums">
      {failed ? (
        <button
          type="button"
          className="min-h-11 text-accent underline"
          onClick={() => setFailed(false)}
        >
          Scorecard unavailable. Retry
        </button>
      ) : feed !== "Connected" ? (
        <p role="status" className="text-muted">
          Waiting for the live feed…
        </p>
      ) : (
        !card && <p role="status">Loading scorecard…</p>
      )}

      {card && row && (
        <>
          <div className="flex gap-5 border-b border-line">
            {card.innings.map(i => (
              <button
                key={i.number}
                type="button"
                aria-pressed={i.number === row.number}
                onClick={() =>
                  select(
                    i.number === card.currentInnings
                      ? null
                      : i.number
                  )
                }
                className="min-h-11 cursor-pointer border-b-2 border-transparent font-bold text-muted aria-pressed:border-secondary aria-pressed:text-ink"
              >
                {team(i)}
              </button>
            ))}
          </div>

          <p className="my-4 text-muted">
            Innings {row.number} ·{" "}
            <strong className="text-ink">
              {row.runs}/{row.wickets}
            </strong>{" "}
            · {row.overs} overs
          </p>

          <div className="overflow-x-auto">
            <table
              className={table}
              aria-label={`${team(row)} batting`}
            >
              <thead className="text-muted">
                <tr>
                  <th scope="col" className="text-left">
                    Batter
                  </th>

                  {["R", "B", "4s", "6s", "SR"].map(h => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {row.batting
                  .slice(0, row.wickets + 2)
                  .map(b => (
                    <tr key={b.id}>
                      <th scope="row" className="text-left">
                        {b.name}

                        <span className="block text-sm font-normal text-muted">
                          {b.out ? (
                            "Out"
                          ) : active &&
                            b.id === card.strikerId ? (
                            <strong className="text-accent">
                              ● On strike
                            </strong>
                          ) : active &&
                            b.id === card.nonStrikerId ? (
                            "Non-striker"
                          ) : (
                            "Not out"
                          )}
                        </span>
                      </th>

                      <td className="font-bold">
                        {b.runs}
                      </td>

                      <td>{b.balls}</td>
                      <td>{b.fours}</td>
                      <td>{b.sixes}</td>
                      <td>{b.strikeRate?.toFixed(2) ?? "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <p className="my-4 text-sm text-muted">
            <strong className="text-ink">
              Extras {row.extras.total}
            </strong>
            {" · "}Wd {row.extras.wide}
            {" · "}Nb {row.extras.noBall}
            {" · "}B {row.extras.bye}
            {" · "}Lb {row.extras.legBye}
          </p>

          <table
            className={table}
            aria-label="Bowling figures"
          >
            <thead className="text-muted">
              <tr>
                <th scope="col" className="text-left">
                  Bowler
                </th>

                {["O", "R", "W", "Econ"].map(h => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {row.bowling.map(b => (
                <tr key={b.id}>
                  <th scope="row" className="text-left">
                    {b.name}
                  </th>

                  <td>{b.overs}</td>
                  <td>{b.runs}</td>

                  <td className="font-bold">
                    {b.wickets}
                  </td>

                  <td>{b.economy?.toFixed(2) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {!row.bowling.length && (
            <p className="mt-3 text-muted">
              Waiting for the first ball…
            </p>
          )}
        </>
      )}
    </div>
  );
}