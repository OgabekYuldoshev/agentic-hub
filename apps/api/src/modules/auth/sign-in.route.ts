import { getConnInfo } from "@hono/node-server/conninfo";
import { type Context, Hono } from "hono";
import { z } from "zod";

import { FailureLimiter } from "../../core/failure-limiter.ts";
import type { AuthGateway } from "./auth.ts";

const MINUTE = 60_000;
const signInBody = z.object({ username: z.string().trim().toLowerCase().max(100), password: z.string().max(200) });

function clientAddress(c: Context, trustProxy: boolean): string {
  const forwarded = trustProxy ? c.req.header("x-real-ip") : undefined;
  if (forwarded) return forwarded;
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    // No socket: the app is called directly, in tests
    return "unknown";
  }
}

/**
 * The only Better Auth endpoints open to the outside. Failed logins are counted per address and per username (known or
 * not, so a block does not reveal which names exist).
 */
export function createAuthRoutes(auth: AuthGateway, options: { trustProxy: boolean }) {
  const byAddress = new FailureLimiter(50, 5 * MINUTE);
  const byUsername = new FailureLimiter(10, 15 * MINUTE);

  return new Hono()
    .post("/sign-in/username", async (c) => {
      const body = signInBody.safeParse(
        await c.req.raw
          .clone()
          .json()
          .catch(() => null)
      );
      if (!body.success) return c.json({ code: "INVALID_REQUEST", message: "Login va parolni kiriting" }, 400);

      const address = clientAddress(c, options.trustProxy);
      const { username } = body.data;
      if (byAddress.blocked(address) || byUsername.blocked(username)) {
        const message = "Urinishlar soni oshib ketdi. Birozdan so'ng qayta urinib ko'ring";
        return c.json({ code: "TOO_MANY_ATTEMPTS", message }, 429);
      }

      const response = await auth.handler(c.req.raw);
      if (response.status === 401 || response.status === 422) {
        byAddress.failed(address);
        byUsername.failed(username);
        return c.json({ code: "INVALID_CREDENTIALS", message: "Login yoki parol noto'g'ri" }, 401);
      }
      // The address keeps its count: an attacker could otherwise reset it by signing in to an account of their own
      if (response.ok) byUsername.reset(username);
      return response;
    })
    .post("/sign-out", (c) => auth.handler(c.req.raw));
}
