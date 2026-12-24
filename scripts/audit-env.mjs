import { execFileSync, spawnSync } from "node:child_process";
import console from "node:console";
import { readFileSync } from "node:fs";
import process from "node:process";
import { parseEnv } from "node:util";

const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 32_000_000
  });

const issues = [];

const example = parseEnv(
  readFileSync(".env.example", "utf8")
);

const required = new Set([
  "NODE_ENV",
  "PORT",
  "CLIENT_ORIGIN",
  "POSTGRES_PASSWORD",
  "DATABASE_URL",
  "JWT_SECRET",
  "GEMINI_API_KEY"
]);

const tracked = git("ls-files", "-z")
  .split("\0")
  .filter(Boolean);

for (const file of tracked) {
  if (
    !/^backend\/src\/(config\/env|scripts\/seed-admin)\.ts$/.test(file)
  ) {
    continue;
  }

  const source = readFileSync(file, "utf8");

  for (
    const match of source.matchAll(
      /process\.env\.([A-Z][A-Z0-9_]*)/g
    )
  ) {
    required.add(match[1]);
  }
}

for (const key of required) {
  if (!Object.hasOwn(example, key)) {
    issues.push("Missing in .env.example: " + key);
  }
}

for (const [key, value] of Object.entries(example)) {
  if (
    value.trim() &&
    /SECRET|PASSWORD|TOKEN|API_KEY|PRIVATE_KEY|DATABASE_URL/i.test(key)
  ) {
    issues.push("Leave this example value blank: " + key);
  }
}

const samples = [
  ".env",
  "backend/.env",
  "frontend/.env.local",
  ".env.production",
  ".env.example"
];

for (const file of samples) {
  const { status } = spawnSync("git", [
    "check-ignore",
    "--no-index",
    "-q",
    "--",
    file
  ]);

  const expected = file === ".env.example" ? 1 : 0;

  if (status !== expected) {
    issues.push("Check ignore rules for " + file);
  }
}

const sensitive =
  /(^|\/)(?!\.env\.example$)(\.env(?:\..*)?|[^/]+\.(pem|key|p12|pfx))$/i;

const history = git(
  "log",
  "--all",
  "--format=",
  "--name-only",
  "-z"
).split("\0");

for (const file of new Set([...tracked, ...history])) {
  if (sensitive.test(file)) {
    issues.push(
      "Review tracked or historical file: " + file
    );
  }
}

if (issues.length) {
  for (const issue of issues) {
    console.error(issue);
  }

  process.exitCode = 1;
} else {
  console.log(
    "PASS: environment template, ignore rules and Git path checks"
  );
}