import { once } from "node:events";
import { expect, it, vi } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import { startHeartbeat } from "../src/realtime/heartbeat.js";
import { MatchRooms } from "../src/realtime/match-rooms.js";

it("removes a silent fan and keeps sending balls to a responsive fan", async () => {
  const rooms = new MatchRooms();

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

    const url = `ws://127.0.0.1:${address.port}`;

    async function connect(autoPong: boolean) {
      const incoming = once(hub, "connection");

      const fan = new WebSocket(url, {
        autoPong
      });

      await once(fan, "open");

      const [peer] = await incoming;

      rooms.join("demo", peer);

      return { fan, peer };
    }

    const active = await connect(true);
    const silent = await connect(false);

    vi.useFakeTimers({
      toFake: ["setInterval", "clearInterval"]
    });

    const stop = startHeartbeat(hub);

    const pong = once(active.peer, "pong");
    const ping = once(silent.fan, "ping");

    vi.advanceTimersByTime(30_000);

    await Promise.all([pong, ping]);

    expect(rooms.size("demo")).toBe(2);

    const closed = once(silent.peer, "close");
    const nextPong = once(active.peer, "pong");

    vi.advanceTimersByTime(30_000);

    await Promise.all([closed, nextPong]);

    expect(rooms.size("demo")).toBe(1);

    const received = once(active.fan, "message");

    const ball = {
      type: "ball",
      matchId: "demo",
      seq: 125
    };

    rooms.publish(ball);

    const [data] = await received;

    expect(JSON.parse(data.toString())).toEqual(ball);

    stop();

    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();

    for (const client of hub.clients) {
      client.terminate();
    }

    hub.close();
  }
});