import assert from "node:assert/strict";
import console from "node:console";
import { readFile } from "node:fs/promises";

const report = JSON.parse(
  await readFile("logs/ws-load.json", "utf8")
);

const { clientCount, first, last, events } = report;

assert.equal(clientCount, 50);
assert.ok(Number.isSafeInteger(first) && first > 0);
assert.equal(last, first + 4);
assert.equal(events.length, 250, "Expected 250 receipts");

const delays = [];

for (let id = 1; id <= clientCount; id++) {
  const balls = events.filter(event => event.clientId === id);

  assert.equal(
    balls.length,
    5,
    `Fan ${id} received ${balls.length} balls`
  );

  for (const [index, ball] of balls.entries()) {
    const expected = first + index;
    const label = `Fan ${id}, expected seq ${expected}`;

    assert.equal(
      ball.seq,
      expected,
      `${label}, got ${ball.seq}`
    );

    const delay = ball.receivedAt - Date.parse(ball.createdAt);

    assert.ok(
      Number.isFinite(delay) && delay >= 0,
      `${label}: check timestamps and clocks`
    );

    delays.push(delay);
  }
}

delays.sort((a, b) => a - b);

const p95 = delays[Math.ceil(delays.length * 0.95) - 1];
const max = delays.at(-1);

console.log(`Sequences ${first}-${last}`);
console.log(`P95 latency: ${p95} ms`);
console.log(`Maximum latency: ${max} ms`);

assert.ok(
  max < 1000,
  "At least one delivery took 1 second or longer"
);

console.log("PASS: 50 fans received all 5 balls in order, each under 1 second.");