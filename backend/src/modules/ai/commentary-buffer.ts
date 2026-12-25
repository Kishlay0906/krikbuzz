import { generateCommentaryBatch } from "./commentary.js";

import type {
  CommentaryFacts
} from "./commentary-facts.js";

type Result = {
  line: string;
  source: "gemini" | "groq";
} | null;

type Entry = {
  seq: number;
  facts: CommentaryFacts;
  done: (result: Result) => void;
};

type Group = {
  entries: Entry[];
  timer: ReturnType<typeof setTimeout>;
};

export function createCommentaryBuffer() {
  const groups = new Map<string, Group>();

  async function flush(id: string, group: Group) {
    clearTimeout(group.timer);

    groups.delete(id);

    const rows = group.entries;

    try {
      const replies = await generateCommentaryBatch(
        rows.map(({ seq, facts }) => ({
          seq,
          facts
        }))
      );

      for (const row of rows) {
        const hit = replies.find(
          r => r.seq === row.seq
        );

        row.done(
          hit
            ? {
                line: hit.line,
                source: hit.source
              }
            : null
        );
      }
    } catch {
      for (const row of rows) {
        row.done(null);
      }
    }
  }

  return function queue(
    id: string,
    seq: number,
    facts: CommentaryFacts
  ) {
    return new Promise<Result>(done => {
      let group = groups.get(id);

      if (!group) {
        const fresh: Group = {
          entries: [],

          timer: setTimeout(
            () => void flush(id, fresh),
            13000
          )
        };

        groups.set(id, fresh);

        group = fresh;
      }

      group.entries.push({
        seq,
        facts,
        done
      });

      if (group.entries.length === 6) {
        void flush(id, group);
      }
    });
  };
}