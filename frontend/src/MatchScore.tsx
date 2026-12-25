import { saveScore, SavedScore } from "./SavedScore";
import { AskPanel } from "./AskPanel";
import { FanChat } from "./FanChat";
import { createChatFeed } from "./chat-feed";
import type { Leaderboard as Board } from "./prediction-api";
import { Leaderboard } from "./Leaderboard";
import { PredictionPanel } from "./PredictionPanel";
import { CommentaryFeed } from "./CommentaryFeed";
import { InningsRecap } from "./InningsRecap";

import type {
  CommentaryEvent,
  SummaryEvent
} from "./match-stream";
import { DetailedScorecard } from "./DetailedScorecard";
import { ScoreLine } from "./ScoreLine";
import { DeliveryTimeline } from "./DeliveryTimeline";

import {
  openMatchStream,
  type BallEvent,
  type FeedState
} from "./match-stream";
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
function Celebration({ delivery }: { delivery: BallEvent | undefined }) {
  const [finished, setFinished] = useState(false);

  const label = !delivery?.live
    ? null
    : delivery.wicket
      ? "WICKET"
      : delivery.batRuns === 6
        ? "SIX"
        : delivery.batRuns === 4
          ? "FOUR"
          : null;

  useEffect(() => {
    if (!label) return;

    const timer = window.setTimeout(() => {
      setFinished(true);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [label]);

  if (!label || finished) return null;

  const four = label === "FOUR";
  const six = label === "SIX";
  const trail = "M72 90 Q140 38 246 68";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 260 180"
      className="pointer-events-none absolute right-1 top-[56%] w-[35%] -translate-y-1/2 motion-reduce:hidden sm:top-1/2 sm:right-2 sm:w-[42%] lg:right-10 lg:w-80"
    >
      <g opacity="0">
        <animate
          attributeName="opacity"
          values="0;1;1;0"
          keyTimes="0;.07;.82;1"
          dur="1.5s"
          fill="freeze"
        />

        {four && (
          <>
            <g transform="translate(72 12)">
              <g>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  values="58;0;-78;-68"
                  keyTimes="0;.4;.78;1"
                  dur=".6s"
                  fill="freeze"
                />

                <path
                  d="M0 0V36"
                  stroke="#ff0a54"
                  strokeWidth="8"
                />

                <path
                  d="M0 26L11 40V96Q0 100 -11 96V40Z"
                  fill="#ffe3b3"
                />

                <path
                  d="M-7 43L0 55L7 43V65H-7Z"
                  fill="#d11046"
                />
              </g>
            </g>

            <path
              d={trail}
              stroke="#ff0a54"
              strokeWidth="5"
              fill="none"
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset="1"
            >
              <animate
                attributeName="stroke-dashoffset"
                values="1;0;-1"
                begin=".24s"
                dur=".65s"
              />
            </path>
          </>
        )}

        {label === "WICKET" && (
          <g
            stroke="#ffe3b3"
            strokeWidth="8"
            strokeLinecap="round"
          >
            <path d="M108 36V109 M152 36V109" />

            <path d="M130 36V109">
              <animateTransform
                attributeName="transform"
                type="rotate"
                from="0 130 109"
                to="62 130 109"
                begin=".24s"
                dur=".34s"
                fill="freeze"
              />
            </path>

            {[-1, 1].map(side => (
              <g
                key={side}
                transform={`translate(${130 + side * 11} 30)`}
              >
                <g>
                  <animateMotion
                    path={`M0 0 q${side * 36} -58 ${side * 84} 57`}
                    begin=".24s"
                    dur=".6s"
                    fill="freeze"
                  />

                  <path
                    d="M-9 0H9"
                    stroke="#ff386f"
                    strokeWidth="6"
                  >
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from="0"
                      to={String(side * 320)}
                      begin=".24s"
                      dur=".6s"
                      fill="freeze"
                    />
                  </path>
                </g>
              </g>
            ))}
          </g>
        )}

        <g>
          <animateMotion
            path={
              six
                ? "M70 98 Q130 -12 130 63"
                : four
                  ? "M245 80 L72 90 Q140 38 246 68"
                  : "M244 92 L130 70 Q86 21 22 101"
            }
            keyPoints={
              four
                ? "0;.485;1"
                : six
                  ? "0;.5;1"
                  : "0;.474;1"
            }
            keyTimes="0;.4;1"
            calcMode="linear"
            dur=".6s"
            fill="freeze"
          />

          <g>
            <animateTransform
              attributeName="transform"
              type="scale"
              values={six ? ".3;1;4.2;3.3" : "1;1;1;0"}
              keyTimes="0;.32;.8;1"
              dur=".75s"
              fill="freeze"
            />

            <image
              href={ball}
              x="-15"
              y="-15"
              width="30"
              height="30"
            >
              <animateTransform
                attributeName="transform"
                type="rotate"
                from="0"
                to="355"
                dur=".75s"
                fill="freeze"
              />
            </image>
          </g>
        </g>

        <g opacity="0">
          <animate
            attributeName="opacity"
            from="0"
            to="1"
            begin=".24s"
            dur=".15s"
            fill="freeze"
          />

          <path
            d="M26 116H248L234 166H12Z"
            fill="#d11046"
          />

          <text
            x="130"
            y="156"
            textAnchor="middle"
            fontSize="42"
            fontWeight="800"
            fontStyle="italic"
            fill="#fff5f5"
          >
            {label}
          </text>
        </g>
      </g>
    </svg>
  );
}

export function MatchScore() {
    const [chat] = useState(() => createChatFeed("demo"));
  const [match, setMatch] = useState<MatchSnapshot | null>(null);
  const [error, setError] = useState("");
  const [feed, setFeed] = useState<FeedState>("Connecting");
  const [board, setBoard] = useState<Board | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [summaries, setSummaries] =
  useState<SummaryEvent[]>([]);
  const [lines, setLines] = useState<CommentaryEvent[]>([]);

const [sync, setSync] = useState<{
  through: number;
} | null>(null);
const [attempt, setAttempt] = useState(0);
  const [offline, setOffline] = useState(
    () => !navigator.onLine
  );

  const missing = error === "Demo match not found.";

  useEffect(() => {
    function update() {
      setOffline(!navigator.onLine);
    }

    update();

    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
    useEffect(() => {
    if (match) {
      saveScore(match);
    }
  }, [match]);

   useEffect(() => {
    if (!navigator.onLine) {
      setError("Waiting for a connection.");
      return;
    }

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

      setError("");
      setMatch(data);

disconnect = openMatchStream(
  data,

  (score, ball) => {
    setMatch(score);

    setBalls(old => [
      ...old.filter(b => b.cycleId === ball.cycleId),
      ball
    ]);
  },

  setFeed,

  line => {
    setLines(old =>
      [
        line,
        ...old.filter(c => c.seq !== line.seq)
      ].slice(0, 32)
    );
  }, setSync, event => {
  setSummaries(old => [event, ...old.filter(s =>
    s.cycleId !== event.cycleId || s.innings !== event.innings
  )].slice(0, 4));
}, setBoard, chat.receive);   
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
  }, [attempt, chat]);
    useEffect(() => {
    if (match || missing || !error) return;

    function retry() {
      setAttempt(n => n + 1);
    }

    window.addEventListener("online", retry);

    const timer = offline
      ? undefined
      : window.setTimeout(retry, 15000);

    return () => {
      window.removeEventListener("online", retry);
      window.clearTimeout(timer);
    };
  }, [match, missing, error, offline, attempt]);

    if (error) {
    return (
      <section className="panel">
        <p
          role="status"
          className="mb-4 text-accent"
        >
          {missing
            ? error
            : offline
              ? "You’re offline. We’ll reconnect automatically."
              : "Live score unavailable. Retrying automatically…"}
        </p>

        {!missing && <SavedScore />}

        {!offline && (
          <button
            type="button"
            className="match-link mt-4 cursor-pointer"
            onClick={() => setAttempt(n => n + 1)}
          >
            Try again
          </button>
        )}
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

  const last = balls.at(-1);
  const previous =
  match.innings === 1 && match.cycleId > 1;

const cycle = previous
  ? match.cycleId - 1
  : match.cycleId;
const home = match.battingSide === "home";

  const batting = home ? match.homeTeam : match.awayTeam;

  const opponent = home ? match.awayTeam : match.homeTeam;

  const label =
    match.status === "live"
      ? `Innings ${match.innings}`
      : match.status;

  return (
  <>
    <section
  className="panel motion-safe:[&:has(svg)>img]:opacity-0"
  aria-labelledby="score-title"
>
     <img
  src={ball}
  alt=""
  className="transition-opacity absolute top-1/2 -right-12 -z-10 w-56 -translate-y-1/2 opacity-25 sm:right-0 sm:w-72 sm:opacity-90 lg:right-10 lg:w-80"
/>

      <p className="eyebrow" data-seq={match.lastSeq}>
  Demo · {label} · <span role="status">{feed}</span>
</p>
      {feed === "Offline" && (
        <p className="mt-3 text-accent">
          You’re offline. The score will update
          when you reconnect.
        </p>
      )}
      <h2 id="score-title" className="mt-3 text-xl font-bold">
        {batting}{" "}
        <span className="text-muted">vs {opponent}</span>
      </h2>

<div className="w-[60%]">
  <ScoreLine
    key={`${match.cycleId}-${match.innings}-${feed}`}
    match={match}
    batting={batting}
  />
</div>

<Celebration
  key={last?.seq}
  delivery={last}
/>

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

  <DeliveryTimeline
  match={match}
  live={balls}
  feed={feed}
/>

<PredictionPanel match={match} last={last} feed={feed} />
<Leaderboard
  key={match.id + ":" + match.cycleId}
  matchId={match.id}
  cycleId={match.cycleId}
  live={board}
  sync={sync}
/>
<FanChat chat={chat} feed={feed} sync={sync} />
<AskPanel
  key={match.id + ":" + match.cycleId}
  match={match}
/>

<DetailedScorecard match={match} feed={feed} />

<InningsRecap
  key={cycle}
  cycle={cycle}
  match={match}
  live={summaries}
  sync={sync}
/>

<CommentaryFeed
  match={match}
  balls={balls}
  lines={lines}
  sync={sync}
/>
  </>
);
}