import console from "node:console";
import { readFile, appendFile } from "node:fs/promises";
import { URL } from "node:url";
import { parseEnv } from "node:util";
import * as webpush from "web-push";

const file = new URL("../../.env", import.meta.url);

const env = parseEnv(
  await readFile(file, "utf8")
);

const subject = env.VAPID_SUBJECT?.trim();

if (
  !subject ||
  !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(subject)
) {
  throw new Error(
    "Set VAPID_SUBJECT to a mailto contact in the root .env."
  );
}

const pub = env.VAPID_PUBLIC_KEY?.trim();

const priv = env.VAPID_PRIVATE_KEY?.trim();

if (pub && priv) {
  webpush.setVapidDetails(
    subject,
    pub,
    priv
  );
} else if (
  "VAPID_PUBLIC_KEY" in env ||
  "VAPID_PRIVATE_KEY" in env
) {
  throw new Error(
    "Incomplete VAPID settings. No keys were changed."
  );
} else {
  const keys = webpush.generateVAPIDKeys();

  webpush.setVapidDetails(
    subject,
    keys.publicKey,
    keys.privateKey
  );

  await appendFile(
    file,
    [
      "",
      "VAPID_PUBLIC_KEY=" + keys.publicKey,
      "VAPID_PRIVATE_KEY=" + keys.privateKey,
      ""
    ].join("\n")
  );
}

console.log("Web Push configuration ready.");