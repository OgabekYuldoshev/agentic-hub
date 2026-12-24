import { USERNAME_PATTERN } from "@adliya/contracts";
import { type Database, schema } from "@adliya/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { username } from "better-auth/plugins/username";
import { eq } from "drizzle-orm";

import type { Env } from "../../core/env.ts";

const DAY = 60 * 60 * 24;

/** What the rest of the API needs of Better Auth. */
export interface AuthGateway {
  handler(request: Request): Promise<Response>;
  /** `setCookies`: the session was prolonged, so its cookie must be sent again. */
  getSession(headers: Headers): Promise<{ sessionId: string; userId: string; setCookies: string[] } | null>;
}

/**
 * Logins, sessions and their HttpOnly cookies. Accounts are made by administrators (see the users module), so sign-up
 * is off, and `app.ts` exposes only the sign-in and sign-out endpoints.
 */
export function createAuth(db: Database, env: Env): AuthGateway {
  const auth = betterAuth({
    baseURL: env.WEB_ORIGIN,
    basePath: "/api/auth",
    secret: env.AUTH_SECRET,
    trustedOrigins: [env.WEB_ORIGIN],
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications
      }
    }),
    user: { fields: { name: "fullName" } },
    emailAndPassword: { enabled: true, disableSignUp: true },
    session: { expiresIn: 7 * DAY, updateAge: DAY },
    // Sign-in has its own limiter: this one would lock out an office behind a single address
    rateLimit: { enabled: false },
    advanced: {
      cookiePrefix: "adliya",
      useSecureCookies: env.WEB_ORIGIN.startsWith("https:"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      database: { generateId: "uuid" }
    },
    databaseHooks: {
      session: {
        create: {
          // Reached only with the right password, so the answer tells a stranger nothing
          before: async (session) => {
            const user = await db.query.users.findFirst({
              columns: { status: true },
              where: eq(schema.users.id, session.userId)
            });
            if (user?.status !== "ACTIVE")
              throw new APIError("FORBIDDEN", { code: "USER_BLOCKED", message: "Hisob bloklangan" });
          }
        }
      }
    },
    plugins: [
      username({
        displayUsername: false,
        minUsernameLength: 3,
        maxUsernameLength: 50,
        usernameValidator: (value) => USERNAME_PATTERN.test(value)
      })
    ]
  });

  return {
    handler: (request) => auth.handler(request),
    async getSession(headers) {
      const { headers: responseHeaders, response } = await auth.api.getSession({ headers, returnHeaders: true });
      if (!response) return null;
      return {
        sessionId: response.session.id,
        userId: response.session.userId,
        setCookies: responseHeaders.getSetCookie()
      };
    }
  };
}
