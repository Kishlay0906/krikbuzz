import { once } from "node:events";
import { expect, it } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import { MatchRooms } from "../src/realtime/match-rooms.js";

it("isolates match events and removes empty rooms", async () => {
  const rooms = new MatchRooms();

  const hub = new WebSocketServer({
    host: "127.0.0.1",
    port: 0
  });

  await once(hub, "listening");

  try {
    const address = hub.address();

    if (!address || typeof address === "string") {
      throw new Error("Expected a TCP port");
    }

    const url = `ws://127.0.0.1:${address.port}`;

    async function connect(matchId: string) {
      const incoming = once(hub, "connection");

      const client = new WebSocket(url);

      const messages: unknown[] = [];

      client.on("message", data => {
        messages.push(JSON.parse(data.toString()));
      });

      await once(client, "open");

      const [peer] = await incoming;

      rooms.join(matchId, peer);

      async function disconnect() {
        const closed = Promise.all([
          once(peer, "close"),
          once(client, "close")
        ]);

        peer.close();

        await closed;
      }

      return { messages, disconnect };
    }

    const a = await connect("demo");
    const b = await connect("demo");
    const c = await connect("other");

    expect(rooms.roomCount).toBe(2);
    expect(rooms.size("demo")).toBe(2);

    const first = {
      type: "test",
      matchId: "demo",
      seq: 1
    };

    const second = {
      type: "test",
      matchId: "demo",
      seq: 2
    };

    const other = {
      type: "test",
      matchId: "other",
      seq: 1
    };

    rooms.publish(first);
    rooms.publish(other);

    await a.disconnect();

    expect(rooms.size("demo")).toBe(1);

    rooms.publish(second);

    await b.disconnect();

    expect(rooms.roomCount).toBe(1);

    await c.disconnect();

    expect(rooms.roomCount).toBe(0);

    expect(a.messages).toEqual([first]);
    expect(b.messages).toEqual([first, second]);
    expect(c.messages).toEqual([other]);
  } finally {
    for (const socket of hub.clients) {
      socket.terminate();
    }

    hub.close();
  }
});