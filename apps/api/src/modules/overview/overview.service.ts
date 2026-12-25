import type { AgentStatus } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { asc, count, eq, sql } from "drizzle-orm";

import type { Actor } from "../../core/actor.ts";
import type { AgentStatisticsService, UsageSlot, UsageTotals } from "../agents/agent-statistics.service.ts";
import type { AiProvidersService, ProviderHealth } from "../ai/ai-providers.service.ts";

const {
  agentKnowledgeBases,
  agents,
  agentTools,
  aiModels,
  aiProviders,
  integrationAgents,
  integrationKeys,
  integrations,
  knowledgeBases,
  knowledgeDocuments,
  knowledgeSettings,
  tools,
  toolServers,
  users
} = schema;

const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_ENDS_SOON_DAYS = 14;
/** A single failure among many answers is not yet a problem of the agent */
const FAILED_SHARE = 0.1;

export type ProblemSubject = "agent" | "provider" | "model" | "knowledgeBase" | "integration";

export interface Problem {
  /** CRITICAL: somebody gets no answers because of it */
  level: "CRITICAL" | "WARNING";
  message: string;
  subject: { type: ProblemSubject; id: string; name: string };
}

export type AgentHealth = "DOWN" | "WARNING" | "OK" | "DRAFT" | "DISABLED";

export interface AgentOverview {
  id: string;
  name: string;
  modelName: string;
  health: AgentHealth;
  /** What is wrong with it, the worst first */
  issues: string[];
  /** The last 24 hours */
  requests: number;
  failed: number;
  averageMs: number | null;
}

/** A part is null for those without the right to see it. */
export interface Overview {
  problems: Problem[];
  agents: AgentOverview[] | null;
  usage: { running: number; day: UsageTotals; week: UsageSlot[] } | null;
  knowledge: { bases: number; documents: number; pending: number } | null;
  tools: { servers: number; tools: number } | null;
  models: { models: number; providers: number } | null;
  integrations: { total: number; active: number } | null;
  users: { total: number; blocked: number } | null;
}

interface AgentState {
  id: string;
  name: string;
  status: AgentStatus;
  version: number;
  modelName: string;
  /** Switched off itself or with its provider */
  modelOff: boolean;
  providerId: string;
}

const HEALTH_ORDER: AgentHealth[] = ["DOWN", "WARNING", "OK", "DRAFT", "DISABLED"];

const listed = (names: string[]) =>
  names.length > 3 ? `${names.slice(0, 3).join(", ")} va yana ${names.length - 3} ta` : names.join(", ");

const countOf = (condition: ReturnType<typeof sql>) => sql<number>`(count(*) filter (where ${condition}))::int`;

interface Dependencies {
  db: Database;
  statistics: Pick<AgentStatisticsService, "overall">;
  providers: Pick<AiProvidersService, "health">;
}

/** The state of the whole platform at a glance: what works, what does not and where to go. */
export function createOverviewService({ db, statistics, providers }: Dependencies) {
  async function agentStates(): Promise<AgentState[]> {
    const rows = await db
      .select({ agent: agents, model: aiModels, provider: aiProviders })
      .from(agents)
      .innerJoin(aiModels, eq(aiModels.id, agents.modelId))
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .orderBy(asc(agents.name));
    return rows.map(({ agent, model, provider }) => ({
      id: agent.id,
      name: agent.name,
      status: agent.status,
      version: agent.version,
      modelName: model.name,
      modelOff: !(model.isActive && provider.isActive),
      providerId: provider.id
    }));
  }

  /** Tools an agent has but cannot call: closed, gone from its server, or the system is switched off. */
  const brokenTools = () =>
    db
      .select({ agentId: agentTools.agentId, title: tools.title })
      .from(agentTools)
      .innerJoin(tools, eq(tools.id, agentTools.toolId))
      .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
      .where(sql`${tools.access} <> 'READ' or ${tools.isMissing} or not ${toolServers.isActive}`)
      .orderBy(asc(tools.title));

  async function agentPart(states: AgentState[], health: ProviderHealth[]) {
    const [usage, broken] = await Promise.all([statistics.overall(), brokenTools()]);
    const problems: Problem[] = [];

    const overviews = states.map((agent): AgentOverview => {
      const pulse = usage.agents.find(({ agentId }) => agentId === agent.id);
      const { requests = 0, failed = 0, done = 0, averageMs = null } = pulse ?? {};
      const own: { level: Problem["level"]; message: string }[] = [];
      if (agent.version === 0) own.push({ level: "CRITICAL", message: "Ko'rsatma yozilmagan: agent javob bermaydi" });
      if (agent.modelOff) own.push({ level: "CRITICAL", message: `"${agent.modelName}" modeli o'chirib qo'yilgan` });
      if (pulse?.failingWith != null)
        own.push({
          level: "CRITICAL",
          message: `Oxirgi so'rovlarga javob bera olmadi: ${pulse.failingWith || "sababi noma'lum"}`
        });
      else if (failed > 0 && failed / (done + failed) >= FAILED_SHARE)
        own.push({ level: "WARNING", message: `24 soatda ${done + failed} ta javobdan ${failed} tasi xatolik` });
      const lost = broken.filter(({ agentId }) => agentId === agent.id).map(({ title }) => title);
      if (lost.length > 0) own.push({ level: "WARNING", message: `Toollar ishlamaydi: ${listed(lost)}` });

      const summary = { id: agent.id, name: agent.name, modelName: agent.modelName, requests, failed, averageMs };
      // Nobody waits for the answers of the others
      if (agent.status !== "ACTIVE") return { ...summary, health: agent.status, issues: [] };

      problems.push(...own.map((issue) => ({ ...issue, subject: subjectOf("agent", agent) })));
      // Told once, as a problem of the server, however many agents it stops
      const unreachable = !agent.modelOff && health.some(({ id, error }) => id === agent.providerId && error !== null);
      const issues = own.map(({ message }) => message);
      if (unreachable) issues.unshift("Model serveri javob bermayapti");
      let state: AgentHealth = "OK";
      if (unreachable || own.some(({ level }) => level === "CRITICAL")) state = "DOWN";
      else if (own.length > 0) state = "WARNING";
      return { ...summary, health: state, issues };
    });
    overviews.sort((a, b) => HEALTH_ORDER.indexOf(a.health) - HEALTH_ORDER.indexOf(b.health));
    return { overviews, usage, problems };
  }

  /** Servers that do not answer, by whether anybody depends on them. */
  async function providerProblems(states: AgentState[], health: ProviderHealth[]): Promise<Problem[]> {
    const down = health.filter(({ error }) => error !== null);
    if (down.length === 0) return [];
    const [search] = await db
      .select({ providerId: aiModels.providerId })
      .from(knowledgeSettings)
      .innerJoin(aiModels, eq(aiModels.id, knowledgeSettings.embeddingModelId));
    return down.map((provider) => {
      const stopped = states.filter(({ status, providerId }) => status === "ACTIVE" && providerId === provider.id);
      const effects = [
        ...(stopped.length > 0 ? [`${stopped.length} ta agent ishlamaydi`] : []),
        ...(search?.providerId === provider.id ? ["bilim bazalaridan qidirish ishlamaydi"] : [])
      ];
      return {
        level: effects.length > 0 ? "CRITICAL" : "WARNING",
        message: [`Server javob bermayapti: ${provider.error}`, ...effects].join(". "),
        subject: subjectOf("provider", provider)
      };
    });
  }

  async function knowledgePart() {
    const [bases, [model]] = await Promise.all([
      db
        .select({
          id: knowledgeBases.id,
          name: knowledgeBases.name,
          documents: count(knowledgeDocuments.id),
          ready: countOf(sql`${knowledgeDocuments.status} = 'READY'`),
          failed: countOf(sql`${knowledgeDocuments.status} = 'FAILED'`),
          pending: countOf(sql`${knowledgeDocuments.status} in ('QUEUED', 'PROCESSING')`),
          isUsed: sql<boolean>`exists (
            select from ${agentKnowledgeBases} join ${agents} on ${agents.id} = ${agentKnowledgeBases.agentId}
            where ${agentKnowledgeBases.knowledgeBaseId} = ${knowledgeBases.id} and ${agents.status} = 'ACTIVE'
          )`
        })
        .from(knowledgeBases)
        .leftJoin(knowledgeDocuments, eq(knowledgeDocuments.knowledgeBaseId, knowledgeBases.id))
        .groupBy(knowledgeBases.id)
        .orderBy(asc(knowledgeBases.name)),
      db
        .select({
          id: aiModels.id,
          name: aiModels.name,
          isOn: sql<boolean>`${aiModels.isActive} and ${aiProviders.isActive}`
        })
        .from(knowledgeSettings)
        .innerJoin(aiModels, eq(aiModels.id, knowledgeSettings.embeddingModelId))
        .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
    ]);
    const problems: Problem[] = [];
    if (model && !model.isOn && bases.length > 0)
      problems.push({
        level: "CRITICAL",
        message: "Qidiruv modeli o'chirib qo'yilgan: bilim bazalaridan javob topilmaydi",
        subject: subjectOf("model", model)
      });
    for (const base of bases) {
      const subject = subjectOf("knowledgeBase", base);
      if (base.failed > 0) problems.push({ level: "WARNING", message: `${base.failed} ta hujjat o'qilmadi`, subject });
      if (base.isUsed && base.ready === 0)
        problems.push({ level: "WARNING", message: "Agent foydalanadi, lekin tayyor hujjat yo'q", subject });
    }
    const sumOf = (key: "documents" | "pending") => bases.reduce((sum, base) => sum + base[key], 0);
    return { counts: { bases: bases.length, documents: sumOf("documents"), pending: sumOf("pending") }, problems };
  }

  async function integrationPart() {
    const [all, chosen, keys] = await Promise.all([
      db
        .select({ id: integrations.id, name: integrations.name, isActive: integrations.isActive })
        .from(integrations)
        .orderBy(asc(integrations.name)),
      db
        .select({
          integrationId: integrationAgents.integrationId,
          name: agents.name,
          status: agents.status,
          version: agents.version
        })
        .from(integrationAgents)
        .innerJoin(agents, eq(agents.id, integrationAgents.agentId))
        .orderBy(asc(agents.name)),
      db
        .select({
          integrationId: integrationKeys.integrationId,
          name: integrationKeys.name,
          expiresAt: integrationKeys.expiresAt
        })
        .from(integrationKeys)
    ]);
    const now = Date.now();
    const problems: Problem[] = [];
    // One that was switched off is meant not to work
    const active = all.filter(({ isActive }) => isActive);
    for (const integration of active) {
      const warn = (message: string) =>
        problems.push({ level: "WARNING", message, subject: subjectOf("integration", integration) });
      const own = chosen.filter(({ integrationId }) => integrationId === integration.id);
      const closed = own.filter(({ status, version }) => status !== "ACTIVE" || version === 0);
      if (own.length === 0) warn("Agent biriktirilmagan: tizim hech narsa so'ray olmaydi");
      if (closed.length > 0) warn(`API orqali javob bermaydi: ${listed(closed.map(({ name }) => name))}`);

      const valid = keys.filter(
        ({ integrationId, expiresAt }) =>
          integrationId === integration.id && (expiresAt === null || expiresAt.getTime() > now)
      );
      if (valid.length === 0) warn("Ishlaydigan API kalit yo'q");
      for (const { name, expiresAt } of valid) {
        const days = expiresAt === null ? Number.POSITIVE_INFINITY : (expiresAt.getTime() - now) / DAY_MS;
        if (days <= KEY_ENDS_SOON_DAYS) warn(`"${name}" kalitining muddati ${Math.ceil(days)} kunda tugaydi`);
      }
    }
    return { counts: { total: all.length, active: active.length }, problems };
  }

  const toolCounts = async () => ({
    servers: await db.$count(toolServers, eq(toolServers.isActive, true)),
    tools: await db.$count(tools)
  });

  const modelCounts = async () => ({
    models: await db.$count(aiModels, eq(aiModels.isActive, true)),
    providers: await db.$count(aiProviders, eq(aiProviders.isActive, true))
  });

  const userCounts = async () => ({
    total: await db.$count(users),
    blocked: await db.$count(users, eq(users.status, "BLOCKED"))
  });

  return {
    async get({ permissions }: Pick<Actor, "permissions">): Promise<Overview> {
      const seesAgents = permissions.has("AGENT_READ");
      const seesProviders = seesAgents || permissions.has("AI_MODEL_READ");
      const [states, health] = seesProviders ? await Promise.all([agentStates(), providers.health()]) : [[], []];
      const [servers, agentsSeen, knowledge, integrationsSeen, toolsSeen, models, people] = await Promise.all([
        providerProblems(states, health),
        seesAgents ? agentPart(states, health) : null,
        permissions.has("KNOWLEDGE_READ") ? knowledgePart() : null,
        permissions.has("INTEGRATION_READ") ? integrationPart() : null,
        permissions.has("TOOL_READ") ? toolCounts() : null,
        permissions.has("AI_MODEL_READ") ? modelCounts() : null,
        permissions.has("USER_READ") ? userCounts() : null
      ]);
      const problems = [
        ...servers,
        ...(agentsSeen?.problems ?? []),
        ...(knowledge?.problems ?? []),
        ...(integrationsSeen?.problems ?? [])
      ];
      return {
        problems: [
          ...problems.filter(({ level }) => level === "CRITICAL"),
          ...problems.filter(({ level }) => level === "WARNING")
        ],
        agents: agentsSeen?.overviews ?? null,
        usage: agentsSeen && {
          running: agentsSeen.usage.running,
          day: agentsSeen.usage.day,
          week: agentsSeen.usage.week
        },
        knowledge: knowledge?.counts ?? null,
        tools: toolsSeen,
        models,
        integrations: integrationsSeen?.counts ?? null,
        users: people
      };
    }
  };
}

const subjectOf = (type: ProblemSubject, { id, name }: { id: string; name: string }) => ({ type, id, name });

export type OverviewService = ReturnType<typeof createOverviewService>;
