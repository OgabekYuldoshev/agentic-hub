import { type Logger, pino } from "pino";

import type { Env } from "./env.ts";

export function createLogger(env: Pick<Env, "NODE_ENV">): Logger {
  return pino({
    level: process.env.LOG_LEVEL ?? (env.NODE_ENV === "test" ? "silent" : "info"),
    transport: env.NODE_ENV === "development" ? { target: "pino-pretty" } : undefined
  });
}
