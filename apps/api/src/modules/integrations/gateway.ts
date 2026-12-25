import type { AgentRequestStatus } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { and, asc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";

import { hashOf } from "./integration-keys.ts";
import { PublicApiError } from "./public-error.ts";

const { agentRequests, agents, integrationAgents, integrationKeys, integrations } = schema;

/** The day of a limit begins at midnight in Tashkent, wherever the server stands */
const TODAY = sql`date_trunc('day', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent'`;

export interface Caller {
  integrationId: string;
  actsForUsers: boolean;
}

export interface RequestEnd {
  status: Exclude<AgentRequestStatus, "RUNNING">;
  error?: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
  toolCalls: number;
  totalMs: number;
}

/** Who asks through the public API, how much they may ask, and what it cost. */
export function createGateway(db: Database) {
  const readyAgents = (integrationId: string) =>
    and(eq(integrationAgents.integrationId, integrationId), eq(agents.status, "ACTIVE"), gt(agents.version, 0));

  return {
    async authenticate(authorization: string | undefined): Promise<Caller> {
      const key = /^Bearer ([\x21-\x7e]{1,200})$/i.exec(authorization ?? "")?.[1];
      if (!key) throw new PublicApiError("INVALID_KEY");
      const [found] = await db
        .select({
          keyId: integrationKeys.id,
          integrationId: integrations.id,
          isActive: integrations.isActive,
          actsForUsers: integrations.actsForUsers
        })
        .from(integrationKeys)
        .innerJoin(integrations, eq(integrations.id, integrationKeys.integrationId))
        .where(
          and(
            eq(integrationKeys.hash, hashOf(key)),
            or(isNull(integrationKeys.expiresAt), gt(integrationKeys.expiresAt, sql`now()`))
          )
        );
      if (!found) throw new PublicApiError("INVALID_KEY");
      if (!found.isActive) throw new PublicApiError("INTEGRATION_DISABLED");
      // Once a minute is enough to see that a key is in use
      await db
        .update(integrationKeys)
        .set({ lastUsedAt: sql`now()` })
        .where(
          and(
            eq(integrationKeys.id, found.keyId),
            or(isNull(integrationKeys.lastUsedAt), lt(integrationKeys.lastUsedAt, sql`now() - interval '1 minute'`))
          )
        );
      return { integrationId: found.integrationId, actsForUsers: found.actsForUsers };
    },

    /** The agents that would answer this integration now. */
    agents: ({ integrationId }: Caller) =>
      db
        .select({ id: agents.id, name: agents.name, description: agents.description })
        .from(integrationAgents)
        .innerJoin(agents, eq(agents.id, integrationAgents.agentId))
        .where(readyAgents(integrationId))
        .orderBy(asc(agents.name)),

    /**
     * Lets a question in and begins its record. The integration is locked meanwhile, so questions sent at once cannot
     * slip past the limit together, whichever instance of the API they reach. Tokens are known only at the end, so
     * answers already begun may go over the daily limit.
     */
    begin: ({ integrationId }: Caller, agentId: string): Promise<string> =>
      db.transaction(async (tx) => {
        const [limits] = await tx
          .select({ perMinute: integrations.requestsPerMinute, perDay: integrations.tokensPerDay })
          .from(integrations)
          .where(eq(integrations.id, integrationId))
          .for("update");
        if (!limits) throw new PublicApiError("INVALID_KEY");
        const [agent] = await tx
          .select({ name: agents.name })
          .from(integrationAgents)
          .innerJoin(agents, eq(agents.id, integrationAgents.agentId))
          .where(and(readyAgents(integrationId), eq(agents.id, agentId)));
        if (!agent) throw new PublicApiError("AGENT_NOT_FOUND");

        // `now()` stands still in a transaction, and this one may have waited for the lock
        const [minute] = await tx
          .select({
            asked: sql<number>`count(*)::int`,
            retryAfter: sql<number>`ceil(extract(epoch from min(${agentRequests.createdAt}) + interval '1 minute' - clock_timestamp()))::int`
          })
          .from(agentRequests)
          .where(
            and(
              eq(agentRequests.integrationId, integrationId),
              gt(agentRequests.createdAt, sql`clock_timestamp() - interval '1 minute'`)
            )
          );
        if (minute && minute.asked >= limits.perMinute)
          throw new PublicApiError("RATE_LIMITED", { retryAfter: Math.max(1, minute.retryAfter) });

        if (limits.perDay !== null) {
          const [day] = await tx
            .select({
              used: sql<number>`coalesce(sum(coalesce(${agentRequests.inputTokens}, 0) + coalesce(${agentRequests.outputTokens}, 0)), 0)`.mapWith(
                Number
              ),
              retryAfter: sql<number>`ceil(extract(epoch from ${TODAY} + interval '1 day' - now()))::int`
            })
            .from(agentRequests)
            .where(and(eq(agentRequests.integrationId, integrationId), sql`${agentRequests.createdAt} >= ${TODAY}`));
          if (day && day.used >= limits.perDay)
            throw new PublicApiError("DAILY_LIMIT_REACHED", { retryAfter: Math.max(1, day.retryAfter) });
        }

        const [request] = await tx
          .insert(agentRequests)
          .values({ integrationId, agentId, agentName: agent.name, createdAt: sql`clock_timestamp()` })
          .returning({ id: agentRequests.id });
        if (!request) throw new Error("The request was not recorded");
        return request.id;
      }),

    /** Answers cut by a stop of the server never got their end. No answer takes an hour. */
    async closeAbandoned(): Promise<void> {
      await db
        .update(agentRequests)
        .set({ status: "FAILED", error: "Server to'xtagan" })
        .where(and(eq(agentRequests.status, "RUNNING"), lt(agentRequests.createdAt, sql`now() - interval '1 hour'`)));
    },

    async end(id: string, end: RequestEnd): Promise<void> {
      await db.update(agentRequests).set(end).where(eq(agentRequests.id, id));
    }
  };
}

export type Gateway = ReturnType<typeof createGateway>;
