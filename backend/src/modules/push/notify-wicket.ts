import { sendNotification } from "web-push";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { ScoreSnapshot } from "../cricket/cricket.types.js";
import { endpoint } from "./push.routes.js";

export async function notifyWicket(
  db: PrismaClient,
  score: ScoreSnapshot
) {
  const subject = process.env.VAPID_SUBJECT;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!subject || !publicKey || !privateKey) return;

  const { matchId, cycleId, lastSeq, legalBalls } = score;

  const match = await db.match.findUnique({
    where: { id: matchId },
    select: {
      homeTeam: true,
      awayTeam: true,
      cycleId: true
    }
  });

  if (!match || match.cycleId !== cycleId) return;

  const team =
    score.battingSide === "home"
      ? match.homeTeam
      : match.awayTeam;

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

  const payload = JSON.stringify({
    title: `Wicket! ${team} ${score.runs}/${score.wickets}`,
    body: `Innings ${score.innings} · ${overs} overs`,
    tag: `wicket-${matchId}-${cycleId}-${lastSeq}`,
    matchId
  });

  let after = "";

  do {
    const rows = await db.pushSubscription.findMany({
      where: {
        matchId,
        ...(after ? { id: { gt: after } } : {})
      },
      orderBy: { id: "asc" },
      take: 8
    });

    const results = await Promise.allSettled(
      rows.map(async row => {
        if (!endpoint.safeParse(row.endpoint).success) {
          return;
        }

        try {
          await sendNotification(
            {
              endpoint: row.endpoint,
              keys: {
                p256dh: row.p256dh,
                auth: row.auth
              }
            },
            payload,
            {
              vapidDetails: {
                subject,
                publicKey,
                privateKey
              },
              TTL: 60,
              timeout: 5000
            }
          );
        } catch (error) {
          const status = (
            error as { statusCode?: number } | null
          )?.statusCode;

          if (status !== 404 && status !== 410) {
            throw error;
          }

          await db.pushSubscription.deleteMany({
            where: {
              id: row.id,
              updatedAt: row.updatedAt
            }
          });
        }
      })
    );

    if (results.some(r => r.status === "rejected")) {
      console.warn("[push] Some wicket alerts failed");
    }

    after = rows.length === 8 ? rows[7]!.id : "";
  } while (after);
}