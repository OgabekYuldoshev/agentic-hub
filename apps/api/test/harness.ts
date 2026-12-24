import { fileURLToPath } from "node:url";
import { createDatabase, migrateDatabase } from "@adliya/db";
import { createTRPCClient, httpBatchStreamLink, httpLink, splitLink } from "@trpc/client";
import pg from "pg";

import { createApp } from "../src/app.ts";
import { loadEnv } from "../src/core/env.ts";
import { createLogger } from "../src/core/logger.ts";
import { createStorage } from "../src/core/storage.ts";
import { createVectorStore } from "../src/core/vector-store.ts";
import { bootstrapAccess } from "../src/modules/auth/bootstrap.ts";
import { createServices } from "../src/services.ts";
import type { AppRouter } from "../src/trpc/router.ts";

const ORIGIN = "http://localhost:5200";
export const ADMIN = { email: "admin@adliya.uz", password: "Admin12345" };

const SERVER = process.env.TEST_DATABASE_SERVER ?? "postgres://adliya:adliya@localhost:5436";

/** The real app on a database of its own (made for one test file, dropped after it) and the SeaweedFS of compose. */
export async function startApp(name: string, options: { embeddingsUrl?: string } = {}) {
  const database = `adliya_test_${name}`;
  const maintenance = new pg.Client({ connectionString: `${SERVER}/postgres` });
  await maintenance.connect();
  await maintenance.query(`drop database if exists ${database} with (force)`);
  await maintenance.query(`create database ${database}`);

  const env = loadEnv({
    NODE_ENV: "test",
    WEB_ORIGIN: ORIGIN,
    DATABASE_URL: `${SERVER}/${database}`,
    AUTH_SECRET: "integration-tests-secret-0123456789abcdef",
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD: ADMIN.password,
    S3_ENDPOINT: process.env.S3_ENDPOINT ?? "http://localhost:8336",
    S3_ACCESS_KEY: "adliya",
    S3_SECRET_KEY: "adliya-secret",
    S3_BUCKET: "adliya-agents-test",
    QDRANT_URL: process.env.QDRANT_URL ?? "http://localhost:6336",
    QDRANT_API_KEY: "adliya-qdrant-dev-key",
    AI_KEYS_SECRET: "integration-tests-ai-keys-secret-0123456789",
    // Nothing listens there unless a test brings a server of its own
    EMBEDDINGS_URL: options.embeddingsUrl ?? "http://127.0.0.1:9/v1",
    EMBEDDINGS_MODEL: "test-embeddings",
    EMBEDDINGS_API_KEY: "good-key",
    KNOWLEDGE_COLLECTION: database
  });
  await migrateDatabase(env.DATABASE_URL, fileURLToPath(new URL("../../../packages/db/drizzle", import.meta.url)));
  const { db, pool } = createDatabase(env.DATABASE_URL);
  await bootstrapAccess(db, env);
  const storage = createStorage(env);
  await storage.ensureBucket();
  const logger = createLogger(env);
  const vectors = createVectorStore(env);
  const dropVectors = async () => {
    const { collections } = await vectors.getCollections();
    const own = collections.filter((collection) => collection.name.startsWith(`${database}_`));
    await Promise.all(own.map((collection) => vectors.deleteCollection(collection.name)));
  };
  await dropVectors();
  const services = createServices({ db, storage, vectors, env, logger });
  const app = createApp({ db, services, env, logger });

  const send = (path: string, init: RequestInit = {}, cookie = "", origin = ORIGIN) => {
    const headers = new Headers(init.headers);
    headers.set("origin", origin);
    if (cookie) headers.set("cookie", cookie);
    return Promise.resolve(app.fetch(new Request(new URL(path, ORIGIN), { ...init, headers })));
  };

  const signIn = (email: string, password: string, origin?: string) =>
    send(
      "/api/auth/sign-in/email",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) },
      "",
      origin
    );

  /** A signed-in browser: a typed tRPC client and plain requests sharing one cookie. */
  async function browser(email: string, password: string) {
    const response = await signIn(email, password);
    if (!response.ok) throw new Error(`Sign-in of ${email} failed: ${response.status} ${await response.text()}`);
    const cookie = response.headers
      .getSetCookie()
      .map((header) => header.split(";")[0])
      .join("; ");
    return { trpc: client(cookie), request: (path: string, init?: RequestInit) => send(path, init, cookie) };
  }

  const client = (cookie = "") => {
    const options = {
      url: `${ORIGIN}/api/trpc`,
      fetch: (url: unknown, init?: unknown) => send(String(url), init as RequestInit, cookie)
    };
    return createTRPCClient<AppRouter>({
      links: [
        splitLink({
          condition: ({ path }) => path === "ai.models.try" || path === "agents.try",
          true: httpBatchStreamLink(options),
          false: httpLink(options)
        })
      ]
    });
  };

  return {
    env,
    db,
    storage,
    vectors,
    indexer: services.knowledgeIndexer,
    send,
    signIn,
    browser,
    anonymous: client(),
    async stop() {
      await services.knowledgeIndexer.stop();
      await dropVectors();
      await pool.end();
      // Not forced: that would cut connections still closing, and Postgres waits a few seconds for them by itself
      await maintenance.query(`drop database if exists ${database}`);
      await maintenance.end();
    }
  };
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;
