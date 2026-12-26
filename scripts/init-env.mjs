import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const secret = () => randomBytes(32).toString("hex");
const password = secret();

const settings = [
  "NODE_ENV=development",
  "PORT=43129",
  "CLIENT_ORIGIN=http://localhost:5173",
  "POSTGRES_PASSWORD=" + password,
  "DATABASE_URL=postgresql://krikbuzz:" + password + "@127.0.0.1:5433/krikbuzz",
  "JWT_SECRET=" + secret(),
  "GEMINI_API_KEY=",
  "ADMIN_EMAIL=",
  "ADMIN_PASSWORD="
];

writeFileSync(".env", settings.join("\n") + "\n", { flag: "wx" });