import { useLayoutEffect, useRef } from "react";
import type { MatchSnapshot } from "./MatchScore";

function Digits({ value }: { value: number }) {
  const text = String(value);

  return (
    <span className="score-reel">
      {[...text].map((digit, index) => (
        <span
          key={text.length - index}
          className="score-digit"
        >
          {digit}
        </span>
      ))}
    </span>
  );
}

type Props = {
  match: MatchSnapshot;
  batting: string;
};

export function ScoreLine({ match, batting }: Props) {
  const row = useRef<HTMLDivElement>(null);

  const previous = useRef<{
    score: MatchSnapshot;
    at: number;
  } | null>(null);

  useLayoutEffect(() => {
    const before = previous.current;
    const now = performance.now();

    previous.current = {
      score: match,
      at: now
    };

    if (
      !row.current ||
      !before ||
      document.hidden ||
      match.lastSeq !== before.score.lastSeq + 1 ||
      now - before.at < 500 ||
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches
    ) {
      return;
    }

    const animations: Animation[] = [];

    const old = before.score;

    function roll(
      reel: Element,
      from: number,
      colour: string
    ) {
      const digits =
        reel.querySelectorAll<HTMLElement>(".score-digit");

      digits.forEach((digit, i) => {
        const prior =
          String(from).at(i - digits.length) ?? "";

        if (prior === digit.textContent) return;

        digit.dataset.old = prior;

        animations.push(
          digit.animate(
            [
              {
                transform: "translateY(100%)",
                color: colour
              },
              {
                transform: "translateY(0)",
                color: "var(--color-text)"
              }
            ],
            {
              duration: 320,
              easing: "cubic-bezier(.2,.75,.25,1)"
            }
          )
        );
      });
    }

    const [runs, wickets] =
      row.current.querySelectorAll(".score-reel");

    if (runs) {
      roll(runs, old.runs, "var(--color-accent)");
    }

    if (wickets) {
      roll(wickets, old.wickets, "var(--color-secondary)");
    }

    const overs =
      row.current.querySelector(".score-overs");

    if (overs && old.legalBalls !== match.legalBalls) {
      animations.push(
        overs.animate(
          [
            {
              color: "var(--color-accent)",
              transform: "translateY(2px)"
            },
            {
              color: "var(--color-muted)",
              transform: "translateY(0)"
            }
          ],
          {
            duration: 350,
            easing: "ease-out"
          }
        )
      );
    }

    return () => {
      animations.forEach(animation => animation.cancel());
    };
  }, [match]);

  return (
    <div
      ref={row}
      className="mt-4 flex flex-wrap items-baseline gap-x-4"
    >
      <p className="score">
        <span className="sr-only">
          {batting}, {match.runs} runs for {match.wickets} wickets
        </span>

        <span aria-hidden="true" className="inline-flex">
          <Digits value={match.runs} />

          <span className="mx-[0.04em] text-primary">
            /
          </span>

          <Digits value={match.wickets} />
        </span>
      </p>

      <p className="score-overs text-muted tabular-nums">
        {match.overs} of {match.oversPerInnings} overs
      </p>
    </div>
  );
}