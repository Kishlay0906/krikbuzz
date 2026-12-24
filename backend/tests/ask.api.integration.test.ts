import { randomUUID } from "node:crypto";
import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { app, getDatabase } from "../src/app.js";
import { geminiText } from "../src/modules/ai/gemini.js";
import { loadMatchState } from "../src/modules/cricket/match-state.js";
import { persistDelivery } from "../src/modules/cricket/persist-delivery.js";

vi.mock("../src/modules/ai/gemini.js", () => ({
  geminiText: vi.fn()
}));

const ai = vi.mocked(geminiText);
const path = "/api/matches/demo/ask";
const top = "Who is the top scorer?";
const answer = "Arjun Mehta leads in the match with 4 runs.";

async function fan() {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({
      name: "Test Fan",
      email: randomUUID() + "@example.test",
      password: randomUUID()
    })
    .expect(201);

  const auth = "Bearer " + res.body.token;

  return (question: string, route = path) =>
    request(app)
      .post(route)
      .set("Authorization", auth)
      .send({ question });
}

describe.runIf(process.env.RUN_ASK_API_TEST === "1")(
  "Ask API",
  () => {
    let db: ReturnType<typeof getDatabase> | undefined;

    beforeAll(async () => {
      const name = process.env.AUTH_TEST_DB;
      const url = new URL(process.env.DATABASE_URL ?? "");

      if (
        process.env.NODE_ENV !== "test" ||
        !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
        !name?.startsWith("krikbuzz_test_") ||
        url.pathname !== "/" + name
      ) {
        throw new Error("Expected an isolated local test database");
      }

      await import("../src/scripts/seed-demo.js");

      db = getDatabase();

      const state = await loadMatchState(db, "demo");

      await persistDelivery(db, state, {
        bowlerId: state.lineups.away[6]!,
        batRuns: 4,
        extraType: "none",
        extras: 0,
        isLegal: true,
        wicket: false
      });
    }, 30000);

    beforeEach(() => {
      ai.mockReset();
    });

    afterAll(async () => {
      await db?.$disconnect();
    });

    it("checks authentication, input and match before calling Gemini", async () => {
      const ask = await fan();

      await request(app)
        .post(path)
        .send({ question: top })
        .expect(401);

      await ask("   ").expect(400);

      await ask(top, "/api/matches/missing/ask").expect(404);

      expect(ai).not.toHaveBeenCalled();
    }, 15000);

    it("answers from stored balls and handles AI failures", async () => {
      const ask = await fan();

      ai.mockResolvedValueOnce(
        '{"intent":"top_scorer","scope":"match"}'
      )
        .mockResolvedValueOnce(
          '{"intent":"unsupported","scope":"match"}'
        )
        .mockResolvedValueOnce(
          '{"intent":"score","scope":"current","answer":"999"}'
        )
        .mockRejectedValueOnce(new Error("Timeout"))
        .mockRejectedValueOnce(
          Object.assign(new Error("Quota"), { status: 429 })
        );

      await ask(top)
        .expect("Cache-Control", "no-store")
        .expect(200, { answer });

      await ask("Who will win tomorrow?").expect(200, {
        answer: "I can't answer that from the recorded match data."
      });

      for (const question of ["Score?", top]) {
        const res = await ask(question).expect(503);

        expect(res.body.error.code).toBe("ASK_UNAVAILABLE");
      }

      await ask(top).expect(200, { answer });

      expect(ai).toHaveBeenCalledTimes(5);
    }, 15000);

    it("blocks request eleven before Gemini and isolates fans", async () => {
      const ask = await fan();
      const other = await fan();

      ai.mockResolvedValue(
        '{"intent":"top_scorer","scope":"match"}'
      );

      for (let i = 0; i < 10; i++) {
        await ask(top).expect(200, { answer });
      }

      const res = await ask(top).expect(429);

      expect(res.body.error.code).toBe("ASK_RATE_LIMITED");

      expect(
        Number(res.headers["retry-after"])
      ).toBeGreaterThan(0);

      expect(ai).toHaveBeenCalledTimes(10);

      await other(top).expect(200, { answer });
    }, 30000);
  }
);