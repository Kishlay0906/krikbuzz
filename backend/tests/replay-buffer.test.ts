import { once } from "node:events";
import { expect, it } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { MatchRooms } from "../src/realtime/match-rooms.js";

it.each([
  {
    name: "deduplicates overlap",
    arrivals: [124, 125, 125, 126],
    reads: [[121, 124]]
  },
  {
    name: "orders arrivals",
    arrivals: [126, 125],
    reads: [[121, 124]]
  },
  {
    name: "fetches a gap",
    arrivals: [126],
    reads: [[121, 124], [125, 125]]
  }
])("$name during replay", async ({ arrivals, reads }) => {
  const rooms = new MatchRooms();

  const queries: number[][] = [];
  const received: number[] = [];

  function publish(seq: number) {
    rooms.publish({
      type: "ball",
      matchId: "demo",
      seq
    });
  }

  const db = {
    match: {
      findUniqueOrThrow: async () => ({
        lastSeq: 124
      })
    },

    delivery: {
      findMany: async (
        { where }: {
          where: {
            seq: {
              gt: number;
              lte: number;
            };
          };
        }
      ) => {
        const { gt, lte } = where.seq;

        queries.push([gt + 1, lte]);

        if (queries.length === 1) {
          arrivals.forEach(publish);
        }

        return Array.from(
          { length: lte - gt },
          (_, i) => ({
            matchId: "demo",
            seq: gt + i + 1
          })
        );
      }
    }
  } as unknown as PrismaClient;

  const hub = new WebSocketServer({
    host: "127.0.0.1",
    port: 0
  });

  await once(hub, "listening");

  try {
    const address = hub.address();

    if (!address || typeof address === "string") {
      throw new Error("Missing port");
    }

    const incoming = once(hub, "connection");

    const fan = new WebSocket(
      `ws://127.0.0.1:${address.port}`
    );

    fan.on("message", data => {
      received.push(JSON.parse(data.toString()).seq);
    });

    await once(fan, "open");

    const [peer] = await incoming;

    await rooms.joinWithReplay(db, "demo", peer, 120);

    publish(127);

    const closed = once(fan, "close");

    peer.close();

    await closed;

    expect(received).toEqual([
      121, 122, 123, 124, 125, 126, 127
    ]);

    expect(queries).toEqual(reads);
  } finally {
    for (const socket of hub.clients) {
      socket.terminate();
    }

    hub.close();
  }
});