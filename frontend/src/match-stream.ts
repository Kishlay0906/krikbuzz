import {
  isChatMessage,
  type ChatMessage
} from "./chat-api";
import type { Leaderboard } from "./prediction-api";
import type { MatchSnapshot } from "./MatchScore";

export type FeedState =
  | "Connecting"
  | "Connected"
  | "Reconnecting"
  | "Offline";

  export type SummaryEvent = {
  type: "inningsSummary";
  matchId: string;
  cycleId: number;
  innings: 1 | 2;
  source: "gemini" | "groq" | "fallback";
  highlights: string[];
};

export function isSummary(s: SummaryEvent) {
  return (
    s?.type === "inningsSummary" &&
    Number.isInteger(s.cycleId) &&
    (s.innings === 1 || s.innings === 2) &&
    (
  s.source === "gemini" ||
  s.source === "groq" ||
  s.source === "fallback"
) &&
    Array.isArray(s.highlights) &&
    s.highlights.length === 3 &&
    s.highlights.every(
      h => typeof h === "string" && h.trim()
    )
  );
}

 export type CommentaryEvent = {
  type: "commentary";
  matchId: string;
  seq: number;
  commentary: string;
  source: "gemini" | "groq" | "cache" | "fallback";
};

export type BallEvent = {
  commentarySource?: CommentaryEvent["source"];
  commentary: string | null;
  createdAt: string;
  type: "ball";
  live?: boolean;
  matchId: string;
  seq: number;
  cycleId: number;
  innings: number;
  over: number;
  batRuns: number;
  extras: number;

  extraType:
    | "none"
    | "wide"
    | "noBall"
    | "bye"
    | "legBye";

  wicket: boolean;
  isLegal: boolean;

  scoreAfter: Omit<
    MatchSnapshot,
    "id" | "homeTeam" | "awayTeam" | "overs" | "runRate"
  >;
};

function toSnapshot(
  base: MatchSnapshot,
  ball: BallEvent
): MatchSnapshot {
  const s = ball.scoreAfter;

  const { legalBalls, runs, wickets, target } = s;

  const ended =
    legalBalls >= s.oversPerInnings * 6 ||
    wickets >= 10 ||
    (target !== null && runs >= target);

  if (ended && s.innings === 1) {
    return {
      ...base,
      ...s,
      innings: 2,
      target: runs + 1,
      battingSide: s.battingSide === "home" ? "away" : "home",
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      overs: "0.0",
      runRate: null
    };
  }

  return {
    ...base,
    ...s,
    status: ended ? "completed" : s.status,

    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,

    runRate:
      legalBalls === 0
        ? null
        : (runs * 6) / legalBalls
  };
}

export function openMatchStream(
  initial: MatchSnapshot,
  onScore: (score: MatchSnapshot, ball: BallEvent) => void,
  onState: (state: FeedState) => void,
  onLine: (line: CommentaryEvent) => void,
  onSync: (cursor: { through: number }) => void,
onSummary: (event: SummaryEvent) => void,
onBoard: (board: Leaderboard) => void,
onChat: (message: ChatMessage) => void
) {
  let lastSeq = initial.lastSeq;
  let attempts = 0;
  let stopped = false;

  let socket: WebSocket | undefined;
  let retryTimer: number | undefined;
  let watchdog: number | undefined;

  const url = new URL("/ws", window.location.href);

  url.protocol =
    location.protocol === "https:" ? "wss:" : "ws:";

  url.searchParams.set("matchId", initial.id);

  function clearConnection() {
    window.clearTimeout(retryTimer);
    window.clearTimeout(watchdog);

    if (!socket) return;

    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;

    socket.close();

    socket = undefined;
  }

  function retry() {
    if (stopped) return;

    clearConnection();

    onState("Reconnecting");

    const delay = Math.min(
      500 * 2 ** attempts,
      10000
    );

    attempts = Math.min(attempts + 1, 5);

    retryTimer = window.setTimeout(
      connect,
      delay + Math.random() * 300
    );
  }

  function watch() {
    window.clearTimeout(watchdog);

    watchdog = window.setTimeout(
      retry,
      15000
    );
  }

  function connect() {
    if (stopped || socket) return;

    window.clearTimeout(retryTimer);

   url.searchParams.set("since", String(lastSeq));
url.searchParams.set("sync", "1");

let synced = false;

    try {
      socket = new WebSocket(url);
    } catch {
      retry();
      return;
    }

    watch();

    socket.onopen = () => {
      onState("Connected");
      watch();
    };

    socket.onerror = retry;

    socket.onclose = retry;

    socket.onmessage = event => {
      try {
const ball:
  | BallEvent
  | CommentaryEvent
  | SummaryEvent
  | (Leaderboard & { type: "leaderboard" })
  | {
      type: "chat";
      matchId: string;
      message: unknown;
    }
  | {
      type: "synced";
      matchId: string;
    }
  = JSON.parse(event.data);

if (ball.matchId !== initial.id) return;
if (ball.type === "chat") {
  if (isChatMessage(ball.message, initial.id)) {
    onChat(ball.message);
  }

  return;
}

if (ball.type === "synced") {
  synced = true;

  onSync({ through: lastSeq });

  return;
}
if (ball.type === "leaderboard") {
  if (
    Number.isInteger(ball.cycleId) &&
    Array.isArray(ball.leaderboard) &&
    ball.leaderboard.every(row =>
      typeof row?.userId === "string" &&
      typeof row.name === "string" &&
      Number.isInteger(row.rank) &&
      row.rank > 0 &&
      Number.isInteger(row.points) &&
      row.points >= 0
    )
  ) {
    onBoard(ball);
  }

  return;
}
if (ball.type === "inningsSummary") {
  if (isSummary(ball)) {
    onSummary(ball);
  }

  return;
}
if (ball.type === "commentary") {
  if (
    Number.isInteger(ball.seq) &&
    typeof ball.commentary === "string" &&
    ball.commentary.trim()
  ) {
    onLine(ball);
  }

  return;
}

if (ball.type !== "ball") return;

        if (ball.seq <= lastSeq) return;

        const s = ball.scoreAfter;

        if (
          ball.seq !== lastSeq + 1 ||
          s?.lastSeq !== ball.seq ||
          !Number.isInteger(s.legalBalls) ||
          !Number.isInteger(s.runs) ||
          !Number.isInteger(s.wickets)
        ) {
          retry();
          return;
        }

        onScore(toSnapshot(initial, ball), {
  ...ball,
  live: synced && !document.hidden
});

        lastSeq = ball.seq;

        attempts = 0;

        watch();
      } catch {
        retry();
      }
    };
  }

  function offline() {
    clearConnection();

    onState("Offline");
  }

  function online() {
    if (stopped || socket) return;

    onState("Reconnecting");

    connect();
  }

  window.addEventListener("offline", offline);
  window.addEventListener("online", online);

  connect();

  return () => {
    stopped = true;

    window.removeEventListener("offline", offline);
    window.removeEventListener("online", online);

    clearConnection();
  };
}