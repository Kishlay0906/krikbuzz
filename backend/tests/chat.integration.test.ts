import { once } from "node:events";
import { WebSocket, WebSocketServer } from "ws";
import { matchRooms } from "../src/realtime/match-rooms.js";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, expect, it, vi } from "vitest";
import { app, getDatabase } from "../src/app.js";
import { geminiText } from "../src/modules/ai/gemini.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));
let db: ReturnType<typeof getDatabase> | undefined;

afterAll(async () => {
  await db?.$disconnect();
});

it.runIf(process.env.RUN_DB_TESTS === "1")(
  "persists only approved messages under the authenticated fan",
  async ({ onTestFinished }) => {
    const name = process.env.AUTH_TEST_DB;
    const url = process.env.DATABASE_URL;

    if (
      !url ||
      !name?.startsWith("krikbuzz_test_") ||
      new URL(url).pathname !== "/" + name
    ) {
      throw new Error("Expected an isolated test database");
    }

    db = getDatabase();

    const matchId = randomUUID();

    await db.match.create({
      data: {
        id: matchId,
        homeTeam: "India",
        awayTeam: "Australia",
        oversPerInnings: 5
      }
    });

    const { body } = await request(app)
      .post("/api/auth/signup")
      .send({
        name: "Test Fan",
        email: `${randomUUID()}@example.test`,
        password: randomUUID()
      })
      .expect(201);
    const hub = new WebSocketServer({
      host: "127.0.0.1",
      port: 0
    });

    onTestFinished(() => {
      for (const socket of hub.clients) {
        socket.terminate();
      }

      hub.close();
    });

    await once(hub, "listening");

    const address = hub.address();

    if (!address || typeof address === "string") {
      throw new Error("Missing port");
    }

    const wsUrl = `ws://127.0.0.1:${address.port}`;

    async function watch(roomId: string) {
      const incoming = once(hub, "connection");

      const client = new WebSocket(wsUrl);

      const events: unknown[] = [];

      client.on("message", data => {
        events.push(JSON.parse(data.toString()));
      });

      await once(client, "open");

      const [peer] = await incoming;

      matchRooms.join(roomId, peer);

      return async () => {
        const closed = once(client, "close");

        peer.close();

        await closed;

        return events;
      };
    }

    const finishA = await watch(matchId);
    const finishB = await watch(matchId);
    const finishOther = await watch(randomUUID());

    const path = `/api/matches/${matchId}/chat`;

    const post = (text: string, route = path) =>
      request(app)
        .post(route)
        .set("Authorization", `Bearer ${body.token}`)
        .send({ text });

    await request(app)
      .post(path)
      .send({ text: "Hi" })
      .expect(401);

    await post("   ").expect(400);

    await post("Hi", "/api/matches/missing/chat").expect(404);

    expect(geminiText).not.toHaveBeenCalled();

    vi.mocked(geminiText)
      .mockResolvedValueOnce('{"decision":"block"}')
      .mockRejectedValueOnce(new Error("Timeout"))
      .mockResolvedValueOnce('{"decision":"allow"}');

    await post("Blocked sample").expect(422);

    await post("Timeout sample").expect(503);

    expect(
      await db.chatMessage.count({
        where: { matchId }
      })
    ).toBe(0);

    const res = await post("  What a six!  ").expect(201);

    const { message } = res.body;

    expect(message.user).toEqual({
      id: body.user.id,
      name: "Test Fan"
    });
    const event = {
      type: "chat",
      matchId,
      message
    };

    expect(await finishA()).toEqual([event]);

    expect(await finishB()).toEqual([event]);

    expect(await finishOther()).toEqual([]);

    const rows = await db.chatMessage.findMany({
      where: { matchId },
      select: {
        id: true,
        userId: true,
        text: true
      }
    });

    expect(rows).toEqual([
      {
        id: message.id,
        userId: body.user.id,
        text: "What a six!"
      }
    ]);
  },
  15000
  
);
it.runIf(process.env.RUN_DB_TESTS === "1")(
  "pages chat by match without repeating tied timestamps",
  async () => {
    const name = process.env.AUTH_TEST_DB;
    const url = process.env.DATABASE_URL;

    if (
      !url ||
      !name?.startsWith("krikbuzz_test_") ||
      new URL(url).pathname !== "/" + name
    ) {
      throw new Error("Expected an isolated test database");
    }

    db = getDatabase();

    const matchId = randomUUID();
    const other = randomUUID();

    const path = `/api/matches/${matchId}/chat`;

    await request(app).get(path).expect(404);

    await db.match.createMany({
      data: [matchId, other].map(id => ({
        id,
        homeTeam: "India",
        awayTeam: "Australia",
        oversPerInnings: 5
      }))
    });

    await request(app).get(path).expect(200, {
      messages: [],
      nextBefore: null
    });

    const user = await db.user.create({
      data: {
        name: "Fan",
        email: `${randomUUID()}@example.test`,
        passwordHash: "unused"
      },
      select: {
        id: true,
        name: true
      }
    });

    const ids = [
      randomUUID(),
      randomUUID(),
      randomUUID()
    ].sort();

    const foreignId = randomUUID();
    const createdAt = new Date();

    await db.chatMessage.createMany({
      data: [...ids, foreignId].map(id => ({
        id,
        createdAt,
        userId: user.id,
        text: "Six!",
        matchId: id === foreignId ? other : matchId
      }))
    });

    const first = await request(app)
      .get(path)
      .query({ limit: 2 })
      .expect(200);

    const expected = ids.map(id => ({
      id,
      matchId,
      user,
      text: "Six!",
      createdAt: createdAt.toISOString()
    }));

    expect(first.body).toEqual({
      messages: expected.slice(1),
      nextBefore: ids[1]
    });

    await request(app)
      .get(path)
      .query({ before: first.body.nextBefore })
      .expect(200, {
        messages: expected.slice(0, 1),
        nextBefore: null
      });

    await request(app)
      .get(path)
      .query({ before: foreignId })
      .expect(400);

    await request(app)
      .get(path)
      .query({ before: "bad" })
      .expect(400);

    await request(app)
      .get(path)
      .query({ limit: 101 })
      .expect(400);

    await request(app)
      .get(path)
      .expect(200, {
        messages: expected,
        nextBefore: null
      });
  },
  15000
);