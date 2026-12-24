import type {
  AgentStatus,
  AiTryEvent,
  agentConfigureSchema,
  agentCreateSchema,
  agentListSchema,
  agentTrySchema,
  agentUpdateSchema,
  Page
} from "@adliya/contracts";
import { AGENT_OUTPUT_TOKENS } from "@adliya/contracts";
import { type Database, type Executor, schema, type Transaction } from "@adliya/db";
import { and, asc, desc, eq, exists, getTableColumns, ilike, inArray, or } from "drizzle-orm";
import type { z } from "zod";

import type { Actor } from "../../core/actor.ts";
import { diff, recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import { containsPattern, orderBy } from "../../core/list.ts";
import type { AiModelsService } from "../ai/ai-models.service.ts";
import { streamAnswer } from "../ai/stream-answer.ts";

const { agentInstructions, agentRoles, agents, aiProviders, roles, userRoles } = schema;
const aiModelsTable = schema.aiModels;

const HISTORY_SIZE = 100;

export interface AgentSummary {
  id: string;
  name: string;
  description: string | null;
  status: AgentStatus;
  internalOnly: boolean;
  /** Not active when it or its provider is switched off: the agent cannot answer then */
  model: { id: string; name: string; isExternal: boolean; isActive: boolean };
  roles: { id: string; code: string; name: string }[];
  updatedAt: Date;
}

export interface AgentView extends AgentSummary {
  /** Empty until they are written for the first time */
  instructions: string;
  /** 0 until then */
  version: number;
  maxOutputTokens: number;
}

/** What a user sees of an agent open to them: nothing of how it is made. */
export interface OpenAgent {
  id: string;
  name: string;
  description: string | null;
}

function explainViolation(error: unknown): never {
  const constraint = violatedConstraint(error);
  if (constraint === "agents_name_key") throw new AppError("AGENT_NAME_TAKEN", { field: "name" });
  if (constraint === "agent_roles_role_id_roles_id_fk") throw new AppError("ROLE_NOT_FOUND", { field: "roleIds" });
  throw error;
}

/**
 * Locks the model's provider against changes until the agent is saved, so that it cannot become external in between
 * (`ai-providers.service.ts` checks the other direction).
 */
async function lockLocation(tx: Transaction, modelId: string): Promise<{ isExternal: boolean }> {
  const [found] = await tx
    .select({ isExternal: aiProviders.isExternal })
    .from(aiModelsTable)
    .innerJoin(aiProviders, eq(aiProviders.id, aiModelsTable.providerId))
    .where(eq(aiModelsTable.id, modelId))
    .for("share");
  if (!found) throw new AppError("AI_MODEL_NOT_FOUND", { field: "modelId" });
  return found;
}

async function setRoles(tx: Transaction, agentId: string, roleIds: string[]): Promise<void> {
  await tx.delete(agentRoles).where(eq(agentRoles.agentId, agentId));
  if (roleIds.length > 0) await tx.insert(agentRoles).values(roleIds.map((roleId) => ({ agentId, roleId })));
}

const roleIdsOf = async (db: Executor, agentId: string) =>
  (await db.select({ id: agentRoles.roleId }).from(agentRoles).where(eq(agentRoles.agentId, agentId))).map(
    ({ id }) => id
  );

export function createAgentsService(db: Database, aiModels: Pick<AiModelsService, "resolve">) {
  const selectAgents = () =>
    db
      .select({ agent: agents, model: aiModelsTable, provider: aiProviders })
      .from(agents)
      .innerJoin(aiModelsTable, eq(aiModelsTable.id, agents.modelId))
      .innerJoin(aiProviders, eq(aiProviders.id, aiModelsTable.providerId));

  async function summariesOf(rows: Awaited<ReturnType<typeof selectAgents>>): Promise<AgentSummary[]> {
    if (rows.length === 0) return [];
    const granted = await db
      .select({ agentId: agentRoles.agentId, id: roles.id, code: roles.code, name: roles.name })
      .from(agentRoles)
      .innerJoin(roles, eq(roles.id, agentRoles.roleId))
      .where(
        inArray(
          agentRoles.agentId,
          rows.map(({ agent }) => agent.id)
        )
      )
      .orderBy(asc(roles.name));
    return rows.map(({ agent, model, provider }) => ({
      id: agent.id,
      name: agent.name,
      description: agent.description,
      status: agent.status,
      internalOnly: agent.internalOnly,
      model: {
        id: model.id,
        name: model.name,
        isExternal: provider.isExternal,
        isActive: model.isActive && provider.isActive
      },
      roles: granted.flatMap(({ agentId, ...role }) => (agentId === agent.id ? role : [])),
      updatedAt: agent.updatedAt
    }));
  }

  async function get(id: string): Promise<AgentView> {
    const rows = await selectAgents().where(eq(agents.id, id));
    const [summary] = await summariesOf(rows);
    const agent = rows[0]?.agent;
    if (!summary || !agent) throw new AppError("AGENT_NOT_FOUND");
    const { instructions, version, maxOutputTokens } = agent;
    return { ...summary, instructions, version, maxOutputTokens };
  }

  async function lockAgent(tx: Transaction, id: string) {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, id)).for("update");
    if (!agent) throw new AppError("AGENT_NOT_FOUND");
    return { agent, entity: { type: "Agent" as const, id, label: agent.name } };
  }

  return {
    get,

    async list(input: z.output<typeof agentListSchema>): Promise<Page<AgentSummary>> {
      const pattern = input.search ? containsPattern(input.search) : null;
      const where = and(
        pattern ? or(ilike(agents.name, pattern), ilike(agents.description, pattern)) : undefined,
        input.status && eq(agents.status, input.status)
      );
      const [rows, total] = await Promise.all([
        selectAgents()
          .where(where)
          .orderBy(...orderBy(input.sort ?? "name,asc", agents, agents.id))
          .limit(input.size)
          .offset((input.page - 1) * input.size),
        db.$count(agents, where)
      ]);
      return { items: await summariesOf(rows), total, page: input.page, size: input.size };
    },

    /** The active agents opened to a role of this user. */
    openTo: (actor: Actor): Promise<OpenAgent[]> =>
      db
        .select({ id: agents.id, name: agents.name, description: agents.description })
        .from(agents)
        .where(
          and(
            eq(agents.status, "ACTIVE"),
            exists(
              db
                .select({ id: agentRoles.roleId })
                .from(agentRoles)
                .innerJoin(userRoles, eq(userRoles.roleId, agentRoles.roleId))
                .where(and(eq(agentRoles.agentId, agents.id), eq(userRoles.userId, actor.id)))
            )
          )
        )
        .orderBy(asc(agents.name)),

    /** The texts the agent has worked by, newest first. */
    async history(id: string) {
      const { agentId: _, ...columns } = getTableColumns(agentInstructions);
      const versions = await db
        .select(columns)
        .from(agentInstructions)
        .where(eq(agentInstructions.agentId, id))
        .orderBy(desc(agentInstructions.version))
        .limit(HISTORY_SIZE);
      // Nothing may be written yet; an unknown agent is another matter
      if (versions.length === 0) await get(id);
      return versions;
    },

    async create(actor: Actor, values: z.output<typeof agentCreateSchema>): Promise<AgentView> {
      const id = await db
        .transaction(async (tx) => {
          const { isExternal } = await lockLocation(tx, values.modelId);
          // Kept inside unless an external model was chosen on purpose
          const internalOnly = !isExternal;
          const [agent] = await tx
            .insert(agents)
            .values({
              ...values,
              instructions: "",
              version: 0,
              internalOnly,
              maxOutputTokens: AGENT_OUTPUT_TOKENS.default
            })
            .returning({ id: agents.id });
          if (!agent) throw new Error("The agent was not created");
          await recordAudit(tx, actor, {
            action: "AGENT_CREATED",
            entity: { type: "Agent", id: agent.id, label: values.name },
            details: { ...values, internalOnly }
          });
          return agent.id;
        })
        .catch(explainViolation);
      return get(id);
    },

    /** What the agent is: its name, status and model. */
    async update(actor: Actor, { id, ...values }: z.output<typeof agentUpdateSchema>): Promise<AgentView> {
      await db
        .transaction(async (tx) => {
          const { agent, entity } = await lockAgent(tx, id);
          const { isExternal } = await lockLocation(tx, values.modelId);
          if (agent.internalOnly && isExternal) throw new AppError("AGENT_INTERNAL_ONLY", { field: "modelId" });
          await tx.update(agents).set(values).where(eq(agents.id, id));
          await recordAudit(tx, actor, { action: "AGENT_UPDATED", entity, details: values });
        })
        .catch(explainViolation);
      return get(id);
    },

    /** How the agent answers, and to whom. */
    async configure(
      actor: Actor,
      { id, roleIds, ...values }: z.output<typeof agentConfigureSchema>
    ): Promise<AgentView> {
      await db
        .transaction(async (tx) => {
          const { agent, entity } = await lockAgent(tx, id);
          const { isExternal } = await lockLocation(tx, agent.modelId);
          if (values.internalOnly && isExternal) throw new AppError("AGENT_INTERNAL_ONLY", { field: "internalOnly" });
          const { instructions, ...limits } = values;
          const rewritten = instructions !== agent.instructions;
          const version = rewritten ? agent.version + 1 : agent.version;
          await tx
            .update(agents)
            .set({ ...values, version })
            .where(eq(agents.id, id));
          if (rewritten)
            await tx.insert(agentInstructions).values({ agentId: id, version, instructions, authorLabel: actor.email });

          const uniqueRoleIds = [...new Set(roleIds)];
          const roleChanges = diff(await roleIdsOf(tx, id), uniqueRoleIds);
          await setRoles(tx, id, uniqueRoleIds);
          await recordAudit(tx, actor, {
            action: "AGENT_UPDATED",
            entity,
            details: { ...limits, version, roles: roleChanges }
          });
        })
        .catch(explainViolation);
      return get(id);
    },

    /** An agent answers as it is typed now, before it is saved. Nothing of it is stored. */
    async try(
      { modelId, internalOnly, ...question }: z.output<typeof agentTrySchema>,
      signal: AbortSignal | undefined
    ): Promise<AsyncIterable<AiTryEvent>> {
      const { model, isExternal } = await aiModels.resolve(modelId);
      if (internalOnly && isExternal) throw new AppError("AGENT_INTERNAL_ONLY", { field: "modelId" });
      return streamAnswer(model, question, signal);
    },

    async remove(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { agent, entity } = await lockAgent(tx, id);
        await tx.delete(agents).where(eq(agents.id, id));
        // The text goes with the agent, so the record keeps the last one
        await recordAudit(tx, actor, {
          action: "AGENT_DELETED",
          entity,
          details: { version: agent.version, instructions: agent.instructions }
        });
      });
    }
  };
}

export type AgentsService = ReturnType<typeof createAgentsService>;
