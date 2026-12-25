import { DetailedScorecard } from "./DetailedScorecard";
import type { MatchSnapshot } from "./MatchScore";

const key = "krikbuzz:demo:score:v1";

export function saveScore(match: MatchSnapshot) {
  if (match.id !== "demo") return;

  const home = match.battingSide === "home";

  const batting = home
    ? match.homeTeam
    : match.awayTeam;

  const opponent = home
    ? match.awayTeam
    : match.homeTeam;

  const snapshot = {
    savedAt: Date.now(),

    matchRef: {
      id: match.id,
      homeTeam: match.homeTeam,
      awayTeam: match.awayTeam,
      cycleId: match.cycleId,
      lastSeq: match.lastSeq
    },

    title: `${batting} vs ${opponent}`,

    score: `${match.runs}/${match.wickets}`,

    details: `Innings ${match.innings} · ${match.overs} overs · Run rate ${match.runRate?.toFixed(2) ?? "—"}`,

    target:
      match.target === null
        ? ""
        : `Target ${match.target}`
  };

  try {
    localStorage.setItem(
      key,
      JSON.stringify(snapshot)
    );
  } catch {
    // Keep the live feed running if storage is unavailable.
  }
}

export function SavedScore() {
  try {
    const data = JSON.parse(
      localStorage.getItem(key) ?? "null"
    );

    if (
      !data ||
      !Number.isFinite(data.savedAt) ||
      ![
        data.title,
        data.score,
        data.details,
        data.target
      ].every(value => typeof value === "string")
    ) {
      return null;
    }

    return (
      <div className="mb-5 border-b border-line pb-5">
        <p className="eyebrow text-accent">
          Saved score · Not live
        </p>

        <h2 className="mt-3 text-xl font-bold">
          {data.title}
        </h2>

        <p className="score">
          {data.score}
        </p>

        <p>{data.details}</p>

        {data.target && (
          <p>{data.target}</p>
        )}

        <p className="mt-2 text-sm text-muted">
          Last saved{" "}
          {new Date(data.savedAt).toLocaleString()}
        </p>

        {data.matchRef?.id === "demo" &&
          typeof data.matchRef.homeTeam === "string" &&
          typeof data.matchRef.awayTeam === "string" &&
          Number.isInteger(data.matchRef.cycleId) &&
          Number.isInteger(data.matchRef.lastSeq) && (
            <DetailedScorecard
              match={data.matchRef}
              feed="Offline"
            />
          )}
      </div>
    );
  } catch {
    return null;
  }
}