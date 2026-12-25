import { MAX_FILE_SIZE } from "@agentic-hub/contracts";
import type { Database } from "@agentic-hub/db";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { getHTTPStatusCodeFromError } from "@trpc/server/http";
import { sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Logger } from "pino";

import type { Env } from "./core/env.ts";
import { AppError } from "./core/errors.ts";
import { loadActor } from "./modules/auth/actor-loader.ts";
import { createAuth } from "./modules/auth/auth.ts";
import { createAuthRoutes } from "./modules/auth/sign-in.route.ts";
import { createDownloadRoutes } from "./modules/files/download.route.ts";
import { createPublicRoutes } from "./modules/integrations/public.route.ts";
import type { Services } from "./services.ts";
import { appRouter } from "./trpc/router.ts";

const MB = 1024 * 1024;

interface Dependencies {
  db: Database;
  services: Services;
  env: Env;
  logger: Logger;
}

export function createApp({ db, services, env, logger }: Dependencies): Hono {
  const auth = createAuth(db, env);

  const tooLarge = (c: Context) => c.json({ code: "PAYLOAD_TOO_LARGE", message: "So'rov hajmi juda katta" }, 413);
  const jsonLimit = bodyLimit({ maxSize: MB, onError: tooLarge });
  const uploadLimit = bodyLimit({ maxSize: MAX_FILE_SIZE + MB, onError: tooLarge });

  const app = new Hono();
  app.use(secureHeaders());
  // Besides SameSite cookies: browsers name the page behind every write, and only our own may send one
  app.use((c, next) => {
    const origin = c.req.header("origin");
    const reads = c.req.method === "GET" || c.req.method === "HEAD";
    if (reads || origin === undefined || origin === env.WEB_ORIGIN) return next();
    return Promise.resolve(c.json({ code: "FOREIGN_ORIGIN", message: "So'rov manbasi ruxsat etilmagan" }, 403));
  });
  app.use((c, next) =>
    c.req.header("content-type")?.startsWith("multipart/form-data") ? uploadLimit(c, next) : jsonLimit(c, next)
  );

  app.get("/api/health", async (c) => {
    await db.execute(sql`select 1`);
    return c.json({ status: "ok" });
  });

  app.route("/api/auth", createAuthRoutes(auth, { trustProxy: env.TRUST_PROXY }));

  app.route("/api/v1", createPublicRoutes({ gateway: services.gateway, agents: services.agents, logger }));

  app.route(
    "/api",
    createDownloadRoutes({
      sources: { files: services.files.open, "knowledge-documents": services.knowledge.openDocument },
      authenticate: async (headers) => {
        const session = await auth.getSession(headers);
        return session && loadActor(db, session);
      }
    })
  );

  app.all("/api/trpc/*", (c) =>
    fetchRequestHandler({
      endpoint: "/api/trpc",
      req: c.req.raw,
      router: appRouter,
      createContext: async ({ req, resHeaders }) => {
        const session = await auth.getSession(req.headers);
        for (const cookie of session?.setCookies ?? []) resHeaders.append("set-cookie", cookie);
        return { services, actor: session && (await loadActor(db, session)) };
      },
      onError: ({ error, path }) => {
        if (error.code === "INTERNAL_SERVER_ERROR")
          logger.error({ err: error.cause ?? error, path }, "tRPC call failed");
      }
    })
  );

  app.notFound((c) => c.json({ code: "NOT_FOUND", message: "Manzil topilmadi" }, 404));
  app.onError((error, c) => {
    if (error instanceof AppError) {
      return c.json(
        { code: error.appCode, message: error.message },
        getHTTPStatusCodeFromError(error) as ContentfulStatusCode
      );
    }
    if ("getResponse" in error) return error.getResponse();
    logger.error({ err: error, path: c.req.path }, "Request failed");
    return c.json({ code: "INTERNAL_ERROR", message: "Kutilmagan xatolik yuz berdi" }, 500);
  });

  return app;
}
