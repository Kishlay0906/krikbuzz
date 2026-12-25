import { createHash } from "node:crypto";
import process from "node:process";
import console from "node:console";
import { sendNotification } from "web-push";
import { getDatabase } from "../dist/app.js";
import { endpoint } from "../dist/modules/push/push.routes.js";

const db = getDatabase();

try {
  const rows = await db.pushSubscription.findMany({
    where: { matchId: "demo" }
  });

  const row = rows.find(r =>
    createHash("sha256")
      .update(r.endpoint)
      .digest("hex")
      .slice(0, 16) === process.argv[2]
  );

  if (!row || !endpoint.safeParse(row.endpoint).success) {
    console.log(
      "No matching valid subscription. Toggle alerts off and on."
    );
  } else {
    const result = await sendNotification(
      {
        endpoint: row.endpoint,
        keys: {
          p256dh: row.p256dh,
          auth: row.auth
        }
      },
      JSON.stringify({
        matchId: "demo",
        title: "Krikbuzz test",
        body: "Your device received a test push.",
        tag: "krikbuzz-test"
      }),
      {
        TTL: 60,
        timeout: 10000,
        vapidDetails: {
          subject: process.env.VAPID_SUBJECT,
          publicKey: process.env.VAPID_PUBLIC_KEY,
          privateKey: process.env.VAPID_PRIVATE_KEY
        }
      }
    );

    console.log("Provider accepted:", result.statusCode);
  }
} catch (e) {
  console.log(
    "Test failed:",
    e.statusCode ?? e.code ?? e.name
  );

  process.exitCode = 1;
} finally {
  await db.$disconnect();
}