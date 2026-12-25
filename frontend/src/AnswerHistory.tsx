export type MatchAnswer = {
  id: number;
  question: string;
  answer: string;
  receivedAt: string;
};

const clock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
});

function AnswerTime({ entry }: { entry: MatchAnswer }) {
  return (
    <time
      dateTime={entry.receivedAt}
      className="shrink-0 text-sm tabular-nums text-muted"
    >
      {clock.format(new Date(entry.receivedAt))}
    </time>
  );
}

export function AnswerHistory({
  entries
}: {
  entries: MatchAnswer[];
}) {
  const [latest, ...earlier] = entries;

  return (
    <div className="[overflow-wrap:anywhere]">
      <div role="status" aria-atomic="true">
        {latest && (
          <div
            key={latest.id}
            className="ask-reveal mt-4 border-l-2 border-secondary bg-black/30 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow">Last answer</span>

              <AnswerTime entry={latest} />
            </div>

            <p dir="auto" className="mt-3 text-muted">
              {latest.question}
            </p>

            <p dir="auto" className="mt-1 text-xl font-bold">
              {latest.answer}
            </p>
          </div>
        )}
      </div>

      {earlier.length > 0 && (
        <details className="mt-3 border-t border-line">
          <summary className="min-h-11 cursor-pointer py-3 font-bold text-accent">
            Earlier answers ({earlier.length})
          </summary>

          <ol className="divide-y divide-line">
            {earlier.map(entry => (
              <li key={entry.id} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-muted">
                  <p dir="auto">{entry.question}</p>

                  <AnswerTime entry={entry} />
                </div>

                <p dir="auto" className="mt-1 font-bold">
                  {entry.answer}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}