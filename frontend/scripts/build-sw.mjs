import { readdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const files = [
  "/index.html",
  "/manifest.webmanifest",

  ...(await readdir("dist/icons"))
    .filter(file => file.endsWith(".png"))
    .map(file => "/icons/" + file),

  ...(await readdir("dist/assets"))
    .filter(file =>
      /\.(js|css|woff2|webp|png|svg)$/.test(file)
    )
    .map(file => "/assets/" + file)
];

await writeFile(
  "dist/sw.js",
  `
const prefix = "krikbuzz-shell-";
const name = prefix + "${randomUUID()}";

const files = ${JSON.stringify(files)};

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(name).then(cache =>
      cache.addAll(
        files.map(path =>
          new Request(path, {
            cache: "reload"
          })
        )
      )
    )
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(key =>
            key.startsWith(prefix) &&
            key !== name
          )
          .map(key => caches.delete(key))
      );

      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;

  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  const path = url.pathname;

  if (
    path === "/api" ||
    path.startsWith("/api/") ||
    path === "/ws"
  ) {
    return;
  }

  const key =
    request.mode === "navigate"
      ? "/index.html"
      : path;

  if (!files.includes(key)) {
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(name);

      return (
        (await cache.match(key)) ||
        fetch(request)
      );
    })()
  );
});
self.addEventListener("push", event => {
  const data = event.data?.json();

  if (data?.matchId !== "demo") return;

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      icon: "/icons/krikbuzz-192.png"
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  event.waitUntil((async () => {
    const url = new URL(
      "/matches/demo",
      self.location.origin
    ).href;

    const tabs = await self.clients.matchAll({
      type: "window"
    });

    const tab = tabs.find(t => t.url === url);

    return tab
      ? tab.focus()
      : self.clients.openWindow(url);
  })());
});
`
);