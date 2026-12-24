import { createAuthClient } from "better-auth/client";

/** Only signing in and out go through Better Auth; the current user comes from tRPC (`entities/session`). */
export const authClient = createAuthClient({ basePath: "/api/auth" });
