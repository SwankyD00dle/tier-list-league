import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { consoleLogger } from "../api/logger";
import { createRouter } from "../api/router";
import { buildRoutes } from "../api/routes";

/** Uses the integration runner's server; migrations explicitly reference public. */
export async function createTestApp(url: string) {
  const databaseName = `http_test_${randomUUID().replaceAll("-", "")}`;
  const admin = postgres(url, { max: 1 });
  const databaseUrl = new URL(url);
  databaseUrl.pathname = `/${databaseName}`;
  const connection = postgres(databaseUrl.toString(), { max: 10 });
  const db = drizzle({ client: connection });
  const router = createRouter(buildRoutes({ db, log: consoleLogger }));
  const server = createServer((req, res) => {
    void router(req, res).catch(() => {
      res.statusCode = 500;
      res.end("Unhandled request error");
    });
  });
  let created = false;
  async function close() {
    try {
      if (server.listening)
        await new Promise<void>((resolve, reject) =>
          server.close((error) => (error ? reject(error) : resolve())),
        );
    } finally {
      try {
        await connection.end();
      } finally {
        try {
          if (created) await admin.unsafe(`DROP DATABASE ${databaseName}`);
        } finally {
          await admin.end();
        }
      }
    }
  }
  try {
    await admin.unsafe(`CREATE DATABASE ${databaseName} TEMPLATE template0 ENCODING 'UTF8'`);
    created = true;
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing test listener address");
    return { origin: `http://127.0.0.1:${address.port}/api`, db, connection, close };
  } catch (error) {
    await close();
    throw error;
  }
}
