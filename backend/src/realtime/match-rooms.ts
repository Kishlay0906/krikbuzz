import { WebSocket } from "ws";
import type { PrismaClient } from "../generated/prisma/client.js";
import { readBallsSince } from "../modules/matches/ball-history.js";

type Progress = {
  sent: number;
  through: number;
  replaying: boolean;
};

export class MatchRooms {
  private readonly rooms = new Map<string, Set<WebSocket>>();

  private readonly progress = new WeakMap<WebSocket, Progress>();

  get roomCount() {
    return this.rooms.size;
  }

  size(matchId: string) {
    return this.rooms.get(matchId)?.size ?? 0;
  }

  join(matchId: string, client: WebSocket) {
    const room =
      this.rooms.get(matchId) ?? new Set<WebSocket>();

    if (room.has(client)) return;

    room.add(client);

    this.rooms.set(matchId, room);

    client.once("close", () => {
      this.progress.delete(client);

      room.delete(client);

      if (room.size === 0) {
        this.rooms.delete(matchId);
      }
    });
  }

  async joinWithReplay(
    db: PrismaClient,
    matchId: string,
    client: WebSocket,
    since: number
  ) {
    const state: Progress = {
      sent: since,
      through: since,
      replaying: true
    };

    this.progress.set(client, state);

    this.join(matchId, client);

    const match = await db.match.findUniqueOrThrow({
      where: { id: matchId },
      select: { lastSeq: true }
    });

    state.through = Math.max(
      state.through,
      match.lastSeq
    );

    while (state.sent < state.through) {
      if (client.readyState !== WebSocket.OPEN) return;

      const end = Math.min(
        state.sent + 100,
        state.through
      );

      const balls = await readBallsSince(
        db,
        matchId,
        state.sent,
        end
      );

      if (balls.length !== end - state.sent) {
        throw new Error("Incomplete delivery history");
      }

      for (const ball of balls) {
        if (client.readyState !== WebSocket.OPEN) return;

        if (ball.seq !== state.sent + 1) {
          throw new Error("Sequence gap");
        }

        await new Promise<void>((resolve, reject) => {
          client.send(JSON.stringify(ball), error => {
            if (error) reject(error);
            else resolve();
          });
        });

        state.sent = ball.seq;
      }
    }

    state.replaying = false;
  }

  publish<
    T extends {
      matchId: string;
      type: string;
      seq?: number;
    }
  >(event: T) {
    const room = this.rooms.get(event.matchId);

    if (!room) return;

    const message = JSON.stringify(event);

    for (const client of room) {
      if (client.readyState !== WebSocket.OPEN) continue;

      const state = this.progress.get(client);

      const seq =
        event.type === "ball" ? event.seq : undefined;

      if (state && seq !== undefined) {
        if (seq <= state.sent) continue;

        if (state.replaying) {
          state.through = Math.max(state.through, seq);
          continue;
        }
      }

      try {
        client.send(message, error => {
          if (error) client.terminate();
        });

        if (state && seq !== undefined) {
          state.sent = seq;
        }
      } catch {
        client.terminate();
      }
    }
  }
}

export const matchRooms = new MatchRooms();