import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createDatabase, migrateDatabase } from "@agentic-hub/db";
import { serve } from "@hono/node-server";

import { createApp } from "./app.ts";
import { loadEnv } from "./core/env.ts";
import { createLogger } from "./core/logger.ts";
import { createStorage } from "./core/storage.ts";
import { checkVectorStore, createVectorStore } from "./core/vector-store.ts";
import { bootstrapAccess } from "./modules/auth/bootstrap.ts";
import { createServices } from "./services.ts";

// The build copies the migrations next to the bundle; in development they are read from the package
const bundled = fileURLToPath(new URL("./drizzle", import.meta.url));
const migrations = existsSync(bundled)
  ? bundled
  : fileURLToPath(new URL("../../../packages/db/drizzle", import.meta.url));

const env = loadEnv();
const logger = createLogger(env);

await migrateDatabase(env.DATABASE_URL, migrations);
const { db, pool } = createDatabase(env.DATABASE_URL);
pool.on("error", (err) => logger.error({ err }, "Idle database connection failed"));
const { adminCreated } = await bootstrapAccess(db, env);
if (adminCreated) logger.info(`Administrator "${env.ADMIN_EMAIL}" created with the password from ADMIN_PASSWORD`);

const storage = createStorage(env);
await storage.ensureBucket();
const vectors = createVectorStore(env);
await checkVectorStore(vectors);
const services = createServices({ db, storage, vectors, env, logger });
services.knowledgeIndexer.start();
await services.gateway.closeAbandoned();

const server = serve({ fetch: createApp({ db, services, env, logger }).fetch, port: env.API_PORT }, ({ port }) =>
  logger.info(`API: http://localhost:${port}`)
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    const indexerStopped = services.knowledgeIndexer.stop();
    server.close(() => void indexerStopped.then(() => pool.end()).then(() => process.exit(0)));
    // Kept-alive connections must not hold the exit
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
