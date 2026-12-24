import {
  type AgentRequestStatus,
  type AgentStatus,
  INTEGRATION_KEYS_MAX,
  type integrationAgentsSchema,
  type integrationCreateSchema,
  type integrationKeyCreateSchema,
  type integrationReportSchema,
  type integrationRequestListSchema,
  type integrationUpdateSchema,
  type Page
} from "@adliya/contracts";
import { type Database, schema, type Transaction } from "@adliya/db";
import { and, asc, avg, count, desc, eq, gt, inArray, isNull, or, sql, sum } from "drizzle-orm";
import type { z } from "zod";

import { type Actor, requireHolds } from "../../core/actor.ts";
import { diff, recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import { createKey } from "./integration-keys.ts";

const { agentRequests, agents, agentTools, integrationAgents, integrationKeys, integrations, tools, toolServers } =
  schema;

const DAY_MS = 24 * 60 * 60 * 1000;

type IntegrationRow = typeof integrations.$inferSelect;

export interface IntegrationSummary {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  agents: { id: string; name: string }[];
  /** Keys that still work */
  keyCount: number;
  lastUsedAt: Date | null;
}

export interface IntegrationKeyView {
  id: string;
  name: string;
  /** The key itself was shown once and is not kept */
  prefix: string;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
}

export interface IntegrationAgentView {
  id: string;
  name: string;
  description: string | null;
  status: AgentStatus;
  /** Answers through the API: active and with instructions */
  isReady: boolean;
  /** Tools the agent has but this integration does not get: their answers are somebody's own */
  closedTools: string[];
}

export interface IntegrationView {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  requestsPerMinute: number;
  tokensPerDay: number | null;
  actsForUsers: boolean;
  agents: IntegrationAgentView[];
  keys: IntegrationKeyView[];
}

export interface AgentUsage {
  agentName: string;
  requests: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  /** Of the answers that came to their end */
  averageMs: number | null;
}

export interface AgentRequestView {
  id: string;
  agentName: string;
  status: AgentRequestStatus;
  error: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  toolCalls: number;
  totalMs: number | null;
  createdAt: Date;
}

function explainViolation(error: unknown): never {
  if (violatedConstraint(error) === "integrations_name_key")
    throw new AppError("INTEGRATION_NAME_TAKEN", { field: "name" });
  throw error;
}

const isReady = ({ status, version }: { status: AgentStatus; version: number }) => status === "ACTIVE" && version > 0;

export function createIntegrationsService(db: Database) {
  /** Of the tools these agents have: the ones an integration is not given (`toolbox.ts` holds the rule). */
  async function closedTools(agentIds: string[], actsForUsers: boolean) {
    const rows = await db
      .select({ agentId: agentTools.agentId, title: tools.title, userHeader: toolServers.userHeader })
      .from(agentTools)
      .innerJoin(tools, eq(tools.id, agentTools.toolId))
      .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
      .where(
        and(inArray(agentTools.agentId, agentIds), eq(tools.isPersonal, true), sql`${toolServers.authKind} <> 'none'`)
      )
      .orderBy(asc(tools.title));
    return rows.filter(({ userHeader }) => !(actsForUsers && userHeader));
  }

  async function get(id: string): Promise<IntegrationView> {
    const [row] = await db.select().from(integrations).where(eq(integrations.id, id));
    if (!row) throw new AppError("INTEGRATION_NOT_FOUND");
    const [chosen, keys] = await Promise.all([
      db
        .select({
          id: agents.id,
          name: agents.name,
          description: agents.description,
          status: agents.status,
          version: agents.version
        })
        .from(integrationAgents)
        .innerJoin(agents, eq(agents.id, integrationAgents.agentId))
        .where(eq(integrationAgents.integrationId, id))
        .orderBy(asc(agents.name)),
      db
        .select({
          id: integrationKeys.id,
          name: integrationKeys.name,
          prefix: integrationKeys.prefix,
          expiresAt: integrationKeys.expiresAt,
          lastUsedAt: integrationKeys.lastUsedAt,
          createdAt: integrationKeys.createdAt
        })
        .from(integrationKeys)
        .where(eq(integrationKeys.integrationId, id))
        .orderBy(desc(integrationKeys.createdAt))
    ]);
    const closed = await closedTools(
      chosen.map((agent) => agent.id),
      row.actsForUsers
    );
    const { createdAt: _, updatedAt: __, ...details } = row;
    return {
      ...details,
      keys,
      agents: chosen.map(({ version, ...agent }) => ({
        ...agent,
        isReady: isReady({ status: agent.status, version }),
        closedTools: closed.filter(({ agentId }) => agentId === agent.id).map(({ title }) => title)
      }))
    };
  }

  async function lock(tx: Transaction, id: string) {
    const [integration] = await tx.select().from(integrations).where(eq(integrations.id, id)).for("update");
    if (!integration) throw new AppError("INTEGRATION_NOT_FOUND");
    return { integration, entity: entityOf(integration) };
  }

  const entityOf = ({ id, name }: Pick<IntegrationRow, "id" | "name">) => ({
    type: "Integration" as const,
    id,
    label: name
  });

  return {
    get,

    /** All of them: there are as many as systems in the ministry. */
    async list(): Promise<IntegrationSummary[]> {
      const [rows, chosen, keys] = await Promise.all([
        db.select().from(integrations).orderBy(asc(integrations.name)),
        db
          .select({ integrationId: integrationAgents.integrationId, id: agents.id, name: agents.name })
          .from(integrationAgents)
          .innerJoin(agents, eq(agents.id, integrationAgents.agentId))
          .orderBy(asc(agents.name)),
        db
          .select({
            integrationId: integrationKeys.integrationId,
            keyCount: sql<number>`count(*) filter (where ${or(isNull(integrationKeys.expiresAt), gt(integrationKeys.expiresAt, sql`now()`))})::int`,
            lastUsedAt: sql<Date | null>`max(${integrationKeys.lastUsedAt})`.mapWith(integrationKeys.lastUsedAt)
          })
          .from(integrationKeys)
          .groupBy(integrationKeys.integrationId)
      ]);
      return rows.map(({ id, name, description, isActive }) => {
        const own = keys.find(({ integrationId }) => integrationId === id);
        return {
          id,
          name,
          description,
          isActive,
          agents: chosen
            .filter(({ integrationId }) => integrationId === id)
            .map((agent) => ({ id: agent.id, name: agent.name })),
          keyCount: own?.keyCount ?? 0,
          lastUsedAt: own?.lastUsedAt ?? null
        };
      });
    },

    async create(actor: Actor, values: z.output<typeof integrationCreateSchema>): Promise<IntegrationView> {
      const id = await db
        .transaction(async (tx) => {
          const [created] = await tx.insert(integrations).values(values).returning({ id: integrations.id });
          if (!created) throw new Error("The integration was not created");
          await recordAudit(tx, actor, {
            action: "INTEGRATION_CREATED",
            entity: entityOf({ id: created.id, name: values.name }),
            details: values
          });
          return created.id;
        })
        .catch(explainViolation);
      return get(id);
    },

    async update(actor: Actor, { id, ...values }: z.output<typeof integrationUpdateSchema>): Promise<IntegrationView> {
      await db
        .transaction(async (tx) => {
          const { entity } = await lock(tx, id);
          await tx.update(integrations).set(values).where(eq(integrations.id, id));
          await recordAudit(tx, actor, { action: "INTEGRATION_UPDATED", entity, details: values });
        })
        .catch(explainViolation);
      return get(id);
    },

    /** Its keys and its report go with it. */
    async remove(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { entity } = await lock(tx, id);
        await tx.delete(integrations).where(eq(integrations.id, id));
        await recordAudit(tx, actor, { action: "INTEGRATION_DELETED", entity });
      });
    },

    /** Which agents may be given, for choosing. */
    agentOptions: () =>
      db
        .select({ id: agents.id, name: agents.name, description: agents.description, status: agents.status })
        .from(agents)
        .orderBy(asc(agents.name)),

    async setAgents(
      actor: Actor,
      { id, agentIds }: z.output<typeof integrationAgentsSchema>
    ): Promise<IntegrationView> {
      await db.transaction(async (tx) => {
        const { entity } = await lock(tx, id);
        const before = await tx
          .select({ id: integrationAgents.agentId })
          .from(integrationAgents)
          .where(eq(integrationAgents.integrationId, id));
        const change = diff(
          before.map((agent) => agent.id),
          agentIds
        );
        // The other system will read whatever these agents know
        if (change.added.length > 0) requireHolds(actor, ["AGENT_READ"]);
        const found = await tx
          .select({ id: agents.id })
          .from(agents)
          .where(inArray(agents.id, change.added))
          .orderBy(asc(agents.id))
          .for("share");
        if (found.length < change.added.length) throw new AppError("AGENT_NOT_FOUND", { field: "agentIds" });
        if (change.removed.length > 0)
          await tx
            .delete(integrationAgents)
            .where(and(eq(integrationAgents.integrationId, id), inArray(integrationAgents.agentId, change.removed)));
        if (change.added.length > 0)
          await tx.insert(integrationAgents).values(change.added.map((agentId) => ({ integrationId: id, agentId })));
        await recordAudit(tx, actor, { action: "INTEGRATION_UPDATED", entity, details: { agents: change } });
      });
      return get(id);
    },

    /** The only moment the key is seen. */
    async createKey(
      actor: Actor,
      { integrationId, name, days }: z.output<typeof integrationKeyCreateSchema>
    ): Promise<{ key: string }> {
      const { key, hash, prefix } = createKey();
      await db.transaction(async (tx) => {
        const { entity } = await lock(tx, integrationId);
        const owned = await tx.$count(integrationKeys, eq(integrationKeys.integrationId, integrationId));
        if (owned >= INTEGRATION_KEYS_MAX) throw new AppError("INTEGRATION_TOO_MANY_KEYS");
        const expiresAt = days === null ? null : new Date(Date.now() + days * DAY_MS);
        await tx.insert(integrationKeys).values({ integrationId, name, hash, prefix, expiresAt });
        await recordAudit(tx, actor, {
          action: "INTEGRATION_KEY_CREATED",
          entity,
          details: { name, prefix, expiresAt }
        });
      });
      return { key };
    },

    /** It stops working at once. */
    async removeKey(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const [key] = await tx.delete(integrationKeys).where(eq(integrationKeys.id, id)).returning();
        if (!key) throw new AppError("INTEGRATION_KEY_NOT_FOUND");
        const { entity } = await lock(tx, key.integrationId);
        await recordAudit(tx, actor, {
          action: "INTEGRATION_KEY_DELETED",
          entity,
          details: { name: key.name, prefix: key.prefix }
        });
      });
    },

    /** What the agents have cost, by agent. */
    async report({ id, days }: z.output<typeof integrationReportSchema>): Promise<AgentUsage[]> {
      const rows = await db
        .select({
          agentName: agentRequests.agentName,
          requests: count(),
          failed: sql<number>`count(*) filter (where ${agentRequests.status} = 'FAILED')::int`,
          inputTokens: sum(agentRequests.inputTokens).mapWith(Number),
          outputTokens: sum(agentRequests.outputTokens).mapWith(Number),
          averageMs: avg(sql`case when ${agentRequests.status} = 'DONE' then ${agentRequests.totalMs} end`).mapWith(
            Number
          )
        })
        .from(agentRequests)
        .where(
          and(eq(agentRequests.integrationId, id), gt(agentRequests.createdAt, new Date(Date.now() - days * DAY_MS)))
        )
        .groupBy(agentRequests.agentName)
        .orderBy(desc(count()), asc(agentRequests.agentName));
      return rows.map((row) => ({
        ...row,
        inputTokens: row.inputTokens ?? 0,
        outputTokens: row.outputTokens ?? 0,
        averageMs: row.averageMs === null ? null : Math.round(row.averageMs)
      }));
    },

    /** The questions one by one, newest first. */
    async requests(input: z.output<typeof integrationRequestListSchema>): Promise<Page<AgentRequestView>> {
      const where = and(
        eq(agentRequests.integrationId, input.id),
        input.status && eq(agentRequests.status, input.status)
      );
      const [items, total] = await Promise.all([
        db
          .select({
            id: agentRequests.id,
            agentName: agentRequests.agentName,
            status: agentRequests.status,
            error: agentRequests.error,
            inputTokens: agentRequests.inputTokens,
            outputTokens: agentRequests.outputTokens,
            toolCalls: agentRequests.toolCalls,
            totalMs: agentRequests.totalMs,
            createdAt: agentRequests.createdAt
          })
          .from(agentRequests)
          .where(where)
          .orderBy(desc(agentRequests.createdAt), asc(agentRequests.id))
          .limit(input.size)
          .offset((input.page - 1) * input.size),
        db.$count(agentRequests, where)
      ]);
      return { items, total, page: input.page, size: input.size };
    }
  };
}

export type IntegrationsService = ReturnType<typeof createIntegrationsService>;
