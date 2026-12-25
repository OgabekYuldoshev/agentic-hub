import type {
  AgentStatus,
  AiTryEvent,
  agentConfigureSchema,
  agentCreateSchema,
  agentListSchema,
  agentTrySchema,
  agentUpdateSchema,
  conversationSchema,
  Page
} from "@agentic-hub/contracts";
import { AGENT_OUTPUT_TOKENS } from "@agentic-hub/contracts";
import { type Database, type Executor, schema, type Transaction } from "@agentic-hub/db";
import { and, asc, desc, eq, getTableColumns, gt, ilike, inArray, or } from "drizzle-orm";
import type { z } from "zod";

import { type Actor, requireHolds } from "../../core/actor.ts";
import { diff, recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import { containsPattern, orderBy } from "../../core/list.ts";
import type { AiModelsService, ResolvedModel } from "../ai/ai-models.service.ts";
import { type Question, streamAnswer } from "../ai/stream-answer.ts";
import { answerFromPassages } from "../knowledge/grounded-answer.ts";
import type { Search } from "../knowledge/search.ts";
import { attachTools, checkTools, limitColumns } from "../tools/agent-tools.ts";
import type { Toolbox, ToolCaller, ToolRunner } from "../tools/toolbox.ts";

const {
  agentInstructions,
  agentKnowledgeBases,
  agents,
  agentTools,
  aiProviders,
  integrationAgents,
  integrations,
  knowledgeBases,
  tools,
  toolServers
} = schema;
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
  updatedAt: Date;
}

export interface AgentView extends AgentSummary {
  /** Empty until they are written for the first time */
  instructions: string;
  /** 0 until then */
  version: number;
  maxOutputTokens: number;
  /** Where it looks for its answers */
  knowledgeBases: { id: string; name: string; internalOnly: boolean }[];
  /** What it may ask other systems */
  tools: {
    id: string;
    title: string;
    serverId: string;
    serverName: string;
    /** Otherwise the agent answers without it: closed, gone from its server, or the system is switched off */
    isUsable: boolean;
  }[];
}

/** What people see of an agent they may use: nothing of how it is made. */
export interface AvailableAgent {
  id: string;
  name: string;
  description: string | null;
}

interface AgentRow {
  agent: typeof agents.$inferSelect;
  model: typeof aiModelsTable.$inferSelect;
  provider: typeof aiProviders.$inferSelect;
}

function explainViolation(error: unknown): never {
  const constraint = violatedConstraint(error);
  if (constraint === "agents_name_key") throw new AppError("AGENT_NAME_TAKEN", { field: "name" });
  throw error;
}

/**
 * Locks the model's provider against changes until the agent is saved, so that it cannot become external in between
 * (`ai-providers.service.ts` checks the other direction).
 */
async function lockLocation(
  tx: Transaction,
  modelId: string
): Promise<{ isExternal: boolean; supportsTools: boolean }> {
  const [found] = await tx
    .select({
      isExternal: aiProviders.isExternal,
      purpose: aiModelsTable.purpose,
      supportsTools: aiModelsTable.supportsTools
    })
    .from(aiModelsTable)
    .innerJoin(aiProviders, eq(aiProviders.id, aiModelsTable.providerId))
    .where(eq(aiModelsTable.id, modelId))
    .for("share");
  if (!found) throw new AppError("AI_MODEL_NOT_FOUND", { field: "modelId" });
  if (found.purpose !== "CHAT") throw new AppError("AI_MODEL_WRONG_PURPOSE", { field: "modelId" });
  return found;
}

/** What an agent may use: internal documents never reach a model outside, not even one chosen later. */
function checkKnowledge(ids: string[], found: { name: string; internalOnly: boolean }[], internalOnly: boolean): void {
  if (found.length < ids.length) throw new AppError("KNOWLEDGE_BASE_NOT_FOUND", { field: "knowledgeBaseIds" });
  const closed = found.filter((base) => base.internalOnly);
  if (!internalOnly && closed.length > 0)
    throw new AppError("KNOWLEDGE_NEEDS_INTERNAL_AGENT", {
      field: "knowledgeBaseIds",
      detail: closed.map(({ name }) => name).join(", ")
    });
}

const summaryOf = ({ agent, model, provider }: AgentRow): AgentSummary => ({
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
  updatedAt: agent.updatedAt
});

interface Dependencies {
  db: Database;
  aiModels: Pick<AiModelsService, "resolve">;
  search: Search;
  toolRunner: Pick<ToolRunner, "open">;
}

export function createAgentsService({ db, aiModels, search, toolRunner }: Dependencies) {
  const selectAgents = () =>
    db
      .select({ agent: agents, model: aiModelsTable, provider: aiProviders })
      .from(agents)
      .innerJoin(aiModelsTable, eq(aiModelsTable.id, agents.modelId))
      .innerJoin(aiProviders, eq(aiProviders.id, aiModelsTable.providerId));

  async function get(id: string): Promise<AgentView> {
    const [row] = await selectAgents().where(eq(agents.id, id));
    if (!row) throw new AppError("AGENT_NOT_FOUND");
    const { instructions, version, maxOutputTokens } = row.agent;
    const [bases, attached] = await Promise.all([
      db
        .select({ id: knowledgeBases.id, name: knowledgeBases.name, internalOnly: knowledgeBases.internalOnly })
        .from(agentKnowledgeBases)
        .innerJoin(knowledgeBases, eq(knowledgeBases.id, agentKnowledgeBases.knowledgeBaseId))
        .where(eq(agentKnowledgeBases.agentId, id))
        .orderBy(asc(knowledgeBases.name)),
      db
        .select({ tool: tools, server: toolServers })
        .from(agentTools)
        .innerJoin(tools, eq(tools.id, agentTools.toolId))
        .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
        .where(eq(agentTools.agentId, id))
        .orderBy(asc(toolServers.name), asc(tools.title))
    ]);
    return {
      ...summaryOf(row),
      instructions,
      version,
      maxOutputTokens,
      knowledgeBases: bases,
      tools: attached.map(({ tool, server }) => ({
        id: tool.id,
        title: tool.title,
        serverId: server.id,
        serverName: server.name,
        isUsable: tool.access === "READ" && !tool.isMissing && server.isActive
      }))
    };
  }

  async function lockAgent(tx: Transaction, id: string) {
    const [agent] = await tx.select().from(agents).where(eq(agents.id, id)).for("update");
    if (!agent) throw new AppError("AGENT_NOT_FOUND");
    return { agent, entity: { type: "Agent" as const, id, label: agent.name } };
  }

  const attachedBases = async (tx: Executor, id: string) =>
    (
      await tx
        .select({ id: agentKnowledgeBases.knowledgeBaseId })
        .from(agentKnowledgeBases)
        .where(eq(agentKnowledgeBases.agentId, id))
    ).map((base) => base.id);

  const attachedTools = async (tx: Executor, id: string) =>
    (await tx.select({ id: agentTools.toolId }).from(agentTools).where(eq(agentTools.agentId, id))).map(
      (tool) => tool.id
    );

  /** Saves where the agent looks. The bases are locked, so that none becomes internal in between. */
  async function attachKnowledge(tx: Transaction, actor: Actor, id: string, ids: string[], internalOnly: boolean) {
    const change = diff(await attachedBases(tx, id), ids);
    // Through an agent one reads what is in a base
    if (change.added.length > 0) requireHolds(actor, ["KNOWLEDGE_READ"]);
    const found = await tx
      .select({ name: knowledgeBases.name, internalOnly: knowledgeBases.internalOnly })
      .from(knowledgeBases)
      .where(inArray(knowledgeBases.id, ids))
      .orderBy(asc(knowledgeBases.id))
      .for("share");
    checkKnowledge(ids, found, internalOnly);
    if (change.removed.length > 0)
      await tx
        .delete(agentKnowledgeBases)
        .where(and(eq(agentKnowledgeBases.agentId, id), inArray(agentKnowledgeBases.knowledgeBaseId, change.removed)));
    if (change.added.length > 0)
      await tx
        .insert(agentKnowledgeBases)
        .values(change.added.map((knowledgeBaseId) => ({ agentId: id, knowledgeBaseId })));
  }

  async function openTools(
    actor: Actor,
    ids: string[],
    { internalOnly, profile }: { internalOnly: boolean; profile: ResolvedModel["profile"] }
  ): Promise<Toolbox | undefined> {
    if (ids.length === 0) return undefined;
    if (!profile.supportsTools) throw new AppError("AI_MODEL_WITHOUT_TOOLS", { field: "toolIds" });
    requireHolds(actor, ["TOOL_READ"]);
    const found = await db
      .select(limitColumns)
      .from(tools)
      .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
      .where(inArray(tools.id, ids));
    checkTools(ids, found, { internalOnly });
    return toolRunner.open(ids, profile.contextWindow);
  }

  /** Searches first, when there is where, then answers. */
  async function answerFrom(
    { model, profile }: ResolvedModel,
    question: Question,
    baseIds: string[],
    signal: AbortSignal | undefined
  ): Promise<AsyncIterable<AiTryEvent>> {
    if (baseIds.length === 0) return streamAnswer(model, question, signal);
    const passages = await search(baseIds, question, signal);
    return answerFromPassages({ model, contextWindow: profile.contextWindow }, question, passages, signal);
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
      return { items: rows.map(summaryOf), total, page: input.page, size: input.size };
    },

    /** Active agents with instructions: without them an agent would answer as a bare model. */
    available: (): Promise<AvailableAgent[]> =>
      db
        .select({ id: agents.id, name: agents.name, description: agents.description })
        .from(agents)
        .where(and(eq(agents.status, "ACTIVE"), gt(agents.version, 0)))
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
          const { isExternal, supportsTools } = await lockLocation(tx, values.modelId);
          if (agent.internalOnly && isExternal) throw new AppError("AGENT_INTERNAL_ONLY", { field: "modelId" });
          if (!supportsTools && (await tx.$count(agentTools, eq(agentTools.agentId, id))) > 0)
            throw new AppError("AI_MODEL_WITHOUT_TOOLS", { field: "modelId" });
          await tx.update(agents).set(values).where(eq(agents.id, id));
          await recordAudit(tx, actor, { action: "AGENT_UPDATED", entity, details: values });
        })
        .catch(explainViolation);
      return get(id);
    },

    /** How the agent answers. What is not given stays as it was, but is checked against the rest. */
    async configure(actor: Actor, { id, ...values }: z.output<typeof agentConfigureSchema>): Promise<AgentView> {
      await db
        .transaction(async (tx) => {
          const { agent, entity } = await lockAgent(tx, id);
          const { isExternal, supportsTools } = await lockLocation(tx, agent.modelId);
          const {
            instructions = agent.instructions,
            internalOnly = agent.internalOnly,
            maxOutputTokens = agent.maxOutputTokens
          } = values;
          const limits = { internalOnly, maxOutputTokens };
          if (internalOnly && isExternal) throw new AppError("AGENT_INTERNAL_ONLY", { field: "internalOnly" });
          const baseIds = [...new Set(values.knowledgeBaseIds ?? (await attachedBases(tx, id)))];
          const toolIds = [...new Set(values.toolIds ?? (await attachedTools(tx, id)))];
          if (toolIds.length > 0 && !supportsTools) throw new AppError("AI_MODEL_WITHOUT_TOOLS", { field: "toolIds" });
          await attachKnowledge(tx, actor, id, baseIds, internalOnly);
          await attachTools(tx, actor, { id, internalOnly }, toolIds);
          const rewritten = instructions !== agent.instructions;
          const version = rewritten ? agent.version + 1 : agent.version;
          await tx
            .update(agents)
            .set({ ...limits, instructions, version })
            .where(eq(agents.id, id));
          if (rewritten)
            await tx.insert(agentInstructions).values({ agentId: id, version, instructions, authorLabel: actor.email });

          await recordAudit(tx, actor, {
            action: "AGENT_UPDATED",
            entity,
            details: { ...limits, knowledgeBaseIds: baseIds, toolIds, version }
          });
        })
        .catch(explainViolation);
      return get(id);
    },

    /** An agent answers as it is typed now, before it is saved. Nothing of it is stored. */
    async try(
      actor: Actor,
      { modelId, internalOnly, knowledgeBaseIds, toolIds: chosenTools, ...typed }: z.output<typeof agentTrySchema>,
      signal: AbortSignal | undefined
    ): Promise<AsyncIterable<AiTryEvent>> {
      const resolved = await aiModels.resolve(modelId);
      const { profile, isExternal } = resolved;
      if (internalOnly && isExternal) throw new AppError("AGENT_INTERNAL_ONLY", { field: "modelId" });
      const toolIds = [...new Set(chosenTools)];
      const question = { ...typed, toolbox: await openTools(actor, toolIds, { internalOnly, profile }) };
      const baseIds = [...new Set(knowledgeBaseIds)];
      if (baseIds.length === 0) return answerFrom(resolved, question, [], signal);

      requireHolds(actor, ["KNOWLEDGE_READ"]);
      const bases = await db
        .select({ name: knowledgeBases.name, internalOnly: knowledgeBases.internalOnly })
        .from(knowledgeBases)
        .where(inArray(knowledgeBases.id, baseIds));
      checkKnowledge(baseIds, bases, internalOnly);
      return answerFrom(resolved, question, baseIds, signal);
    },

    /**
     * A ready agent answers as it is saved, for an integration: whoever attached its bases and tools had the right to
     * them, and saving keeps them inside the network. Tools closed since then are left out.
     */
    async answer(
      id: string,
      conversation: z.output<typeof conversationSchema>,
      caller: ToolCaller,
      signal: AbortSignal | undefined
    ): Promise<AsyncIterable<AiTryEvent>> {
      const [agent] = await db
        .select()
        .from(agents)
        .where(and(eq(agents.id, id), eq(agents.status, "ACTIVE"), gt(agents.version, 0)));
      if (!agent) throw new AppError("AGENT_NOT_FOUND");
      const [resolved, baseIds, toolIds] = await Promise.all([
        aiModels.resolve(agent.modelId),
        attachedBases(db, id),
        attachedTools(db, id)
      ]);
      if (agent.internalOnly && resolved.isExternal) throw new AppError("AGENT_INTERNAL_ONLY");
      const toolbox =
        toolIds.length > 0 && resolved.profile.supportsTools
          ? await toolRunner.open(toolIds, resolved.profile.contextWindow, caller)
          : undefined;
      const { instructions, maxOutputTokens } = agent;
      // Told of tools it does not have, a model would only promise to use them
      const usable = toolbox && toolbox.labels.size > 0 ? toolbox : undefined;
      return answerFrom(resolved, { ...conversation, instructions, maxOutputTokens, toolbox: usable }, baseIds, signal);
    },

    async remove(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { agent, entity } = await lockAgent(tx, id);
        const users = await tx
          .select({ name: integrations.name })
          .from(integrationAgents)
          .innerJoin(integrations, eq(integrations.id, integrationAgents.integrationId))
          .where(eq(integrationAgents.agentId, id))
          .orderBy(asc(integrations.name));
        if (users.length > 0) throw new AppError("AGENT_IN_USE", { detail: users.map(({ name }) => name).join(", ") });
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
