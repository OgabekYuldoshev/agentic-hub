import { type Executor, schema } from "@agentic-hub/db";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";

const PROVIDER = "credential";

const credentialOf = (userId: string) =>
  and(eq(schema.accounts.userId, userId), eq(schema.accounts.providerId, PROVIDER));

/** Sets the login password in the form Better Auth checks at sign-in. */
export async function setPassword(db: Executor, userId: string, password: string): Promise<void> {
  const hash = await hashPassword(password);
  await db
    .insert(schema.accounts)
    .values({ userId, accountId: userId, providerId: PROVIDER, password: hash })
    .onConflictDoUpdate({
      target: [schema.accounts.providerId, schema.accounts.accountId],
      set: { password: hash, updatedAt: new Date() }
    });
}

export async function passwordMatches(db: Executor, userId: string, password: string): Promise<boolean> {
  const [account] = await db
    .select({ hash: schema.accounts.password })
    .from(schema.accounts)
    .where(credentialOf(userId));
  return account?.hash ? verifyPassword({ hash: account.hash, password }) : false;
}

/** Signs the user out everywhere, except in the session `keep`. */
export async function revokeSessions(db: Executor, userId: string, keep?: string): Promise<void> {
  await db
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), keep ? ne(schema.sessions.id, keep) : undefined));
}
