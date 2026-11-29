import { createServer } from "node:http";
import { consoleLogger } from "./api/logger";
import { createRouter } from "./api/router";
import { buildRoutes } from "./api/routes";
import { getAuthConfig } from "./api/routes/auth/config";
import { startDeadlineWorker } from "./api/routes/round/deadlines";
import { db } from "./database/client";

// Fail before opening the listener or starting background work.
getAuthConfig();

const port = Number(process.env.PORT ?? 3001);
const log = consoleLogger;
const router = createRouter(buildRoutes({ log, db }));

const server = createServer((req, res) => {
  router(req, res).catch((error) => {
    log.error({ error: String(error) }, "Unhandled request error");
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "Internal server error" }));
    }
  });
});

const stopDeadlines = startDeadlineWorker({ log, db });
server.on("close", stopDeadlines);

server.listen(port, () => {
  log.info({ port }, "backend listening");
});
