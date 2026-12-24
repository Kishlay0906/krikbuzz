import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import console from "node:console";
import process from "node:process";
import { URL } from "node:url";
import pg from "pg";

const url = new URL(process.env.DATABASE_URL);

if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
  throw new Error("This test runner expects local PostgreSQL.");
}

const name = "krikbuzz_test_" + randomBytes(8).toString("hex");

const admin = new pg.Client({
  connectionString: url.href
});

url.pathname = "/" + name;

const env = {
  ...process.env,
  NODE_ENV: "test",
  DATABASE_URL: url.href,
  JWT_SECRET: randomBytes(32).toString("hex"),
  RUN_DB_TESTS: "1",
  AUTH_TEST_DB: name
};

await admin.connect();

try {
  await admin.query(`CREATE DATABASE "${name}"`);

  try {
    execSync("npx prisma migrate deploy", {
      env,
      stdio: "inherit"
    });

              if (process.argv.includes("--summary-ws")) {
      execSync("npx vitest run tests/summary-ws.integration.test.ts", {
        env: {
          ...env,
          PORT: "43131",
          GEMINI_API_KEY: "",
          RUN_SUMMARY_WS: "1"
        },
        stdio: "inherit"
      });
    } else if (process.argv.includes("--summaries")) {
      execSync("npx vitest run tests/innings-summary.integration.test.ts", {
        env: {
          ...env,
          RUN_SUMMARY_TEST: "1",
          GEMINI_API_KEY: ""
        },
        stdio: "inherit"
      });
    } else if (process.argv.includes("--ask-api")) {
      execSync("npx vitest run tests/ask.api.integration.test.ts", {
        env: {
          ...env,
          RUN_ASK_API_TEST: "1",
          GEMINI_API_KEY: ""
        },
        stdio: "inherit"
      });
    } else if (process.argv.includes("--ask")) {
  execSync("npx vitest run tests/ask.stats.integration.test.ts", {
    env: {
      ...env,
      RUN_ASK_TEST: "1",
      GEMINI_API_KEY: ""
    },
    stdio: "inherit"
  });
} else if (process.argv.includes("--commentary")) {
  execSync("npx vitest run tests/commentary.integration.test.ts", {
    env: {
      ...env,
      PORT: "43130",
      GEMINI_API_KEY: "",
      RUN_COMMENTARY_TEST: "1"
    },
    stdio: "inherit"
  });
} else if (process.argv.includes("--reconnect")) {
      execSync("node scripts/test-reconnect.mjs", {
        env,
        stdio: "inherit"
      });
    } else if (process.argv.includes("--restart")) {
      execSync("node scripts/test-restart.mjs", {
        env,
        stdio: "inherit"
      });
       } else {
      execSync(
        "npx vitest run tests/jobs.integration.test.ts",
        { env, stdio: "inherit" }
      );

      execSync(
        "npx vitest run tests/auth.integration.test.ts tests/user.repository.test.ts tests/delivery.integration.test.ts tests/chat.integration.test.ts",
        { env, stdio: "inherit" }
      );
    }
  } finally {
    await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);

    console.log("Temporary test database removed.");
  }
} finally {
  await admin.end();
}