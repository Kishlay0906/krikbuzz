import { createServer } from "node:http";
import { env } from "./config/env.js";
import { app } from "./app.js";

const server = createServer(app);

server.listen(env.PORT, () => {
  console.log(`Krikbuzz API listening on port ${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);
});