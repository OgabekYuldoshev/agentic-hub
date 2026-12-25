import { AGENT_USAGE_DAYS, type agentRequestListSchema, type agentStatisticsSchema } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { and, count, desc, eq, gte, inArray, isNotNull, lte, max, type SQL, sql } from "drizzle-orm";
import type { z } from "zod";

import { AppError } from "../../core/errors.ts";
import { listRequests } from "../integrations/agent-requests.ts";

const { agentRequests, agents, integrations } = schema;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Days begin at midnight in Tashkent, wherever the server stands. There is no summer time there */
const TASHKENT_MS = 5 * HOUR_MS;
const ERRORS_SHOWN = 5;
/** So many failures in a row are no accident */
const FAILURES_IN_ROW = 3;

/** What was asked and what it cost, over the chosen period. */
export interface UsageTotals {
  requests: number;
  done: number;
  failed: number;
  cancelled: number;
  inputTokens: number;
  outputTokens: number;
  toolCalls: number;
  /** Of finished answers */
  averageMs: number | null;
  /** 95 of 100 finished answers took no longer */
  slowMs: number | null;
}

/** One hour or day */
export type UsageSlot = Pick<
  UsageTotals,
  "done" | "failed" | "cancelled" | "inputTokens" | "outputTokens" | "averageMs" | "slowMs"
> & { from: Date };

export interface AgentStatistics {
  /** Being answered at this moment, whatever the period */
  running: number;
  /** Ever, not only in the period */
  lastRequestAt: Date | null;
  totals: UsageTotals;
  /** Every hour or day of the period, also the empty ones */
  timeline: UsageSlot[];
  integrations: (UsageTotals & { id: string; name: string })[];
  /** The most frequent ones */
  errors: { message: string; count: number; lastAt: Date | null }[];
}

/** How an agent does now, for the home page */
export interface AgentPulse extends UsageTotals {
  agentId: string;
  /** Why it failed last, when none of its latest answers came through; null: it answers */
  failingWith: string | null;
}

export interface AgentUsageSummary {
  agentId: string;
  requests: number;
  running: number;
}

const countOf = (condition: SQL) => sql<number>`(count(*) filter (where ${condition}))::int`;
const withStatus = (status: "DONE" | "FAILED" | "CANCELLED") => countOf(sql`${agentRequests.status} = ${status}`);
// A stop of the server leaves records without an end, and no answer takes an hour
const running = countOf(
  sql`${agentRequests.status} = 'RUNNING' and ${agentRequests.createdAt} > now() - interval '1 hour'`
);
const total = (column: (typeof agentRequests)["inputTokens" | "outputTokens" | "toolCalls"]) =>
  sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);
const ofFinished = (aggregate: SQL) =>
  sql<number | null>`round(${aggregate} filter (where ${agentRequests.status} = 'DONE'))::int`;

const totals = {
  requests: count(),
  done: withStatus("DONE"),
  failed: withStatus("FAILED"),
  cancelled: withStatus("CANCELLED"),
  inputTokens: total(agentRequests.inputTokens),
  outputTokens: total(agentRequests.outputTokens),
  toolCalls: total(agentRequests.toolCalls),
  averageMs: ofFinished(sql`avg(${agentRequests.totalMs})`),
  slowMs: ofFinished(sql`percentile_cont(0.95) within group (order by ${agentRequests.totalMs})`)
};

const { requests: _, toolCalls: __, ...slotTotals } = totals;
const EMPTY_SLOT: Omit<UsageSlot, "from"> = {
  done: 0,
  failed: 0,
  cancelled: 0,
  inputTokens: 0,
  outputTokens: 0,
  averageMs: null,
  slowMs: null
};

/** The period in whole hours or days, the current one last. */
function periodOf(days: number) {
  const [step, steps] = days === 1 ? [HOUR_MS, 24] : [DAY_MS, days];
  const current = Math.floor((Date.now() + TASHKENT_MS) / step) * step - TASHKENT_MS;
  return { step, steps, from: new Date(current - (steps - 1) * step) };
}

/** How the agents are used through the public API. Trials by administrators are not recorded. */
export function createAgentStatisticsService(db: Database) {
  /** Every hour or day of the period; `scope`: whose requests, all when left out. */
  async function timelineOf({ step, steps, from }: ReturnType<typeof periodOf>, scope?: SQL): Promise<UsageSlot[]> {
    const slot = sql<number>`floor(extract(epoch from ${agentRequests.createdAt} - ${from.toISOString()}::timestamptz) / ${step / 1000}::int)::int`;
    const slots = await db
      .select({ slot, ...slotTotals })
      .from(agentRequests)
      .where(and(scope, gte(agentRequests.createdAt, from)))
      .groupBy(sql`1`);
    const bySlot = new Map(slots.map(({ slot: index, ...counts }) => [index, counts]));
    return Array.from({ length: steps }, (_, index) => ({
      from: new Date(from.getTime() + index * step),
      ...(bySlot.get(index) ?? EMPTY_SLOT)
    }));
  }

  return {
    async get({ id, days }: z.output<typeof agentStatisticsSchema>): Promise<AgentStatistics> {
      const period = periodOf(days);
      const own = eq(agentRequests.agentId, id);
      const inPeriod = and(own, gte(agentRequests.createdAt, period.from));

      const [[agent], [now], [sums], timeline, byIntegration, errors] = await Promise.all([
        db.select({ id: agents.id }).from(agents).where(eq(agents.id, id)),
        db
          .select({ running, lastRequestAt: max(agentRequests.createdAt) })
          .from(agentRequests)
          .where(own),
        db.select(totals).from(agentRequests).where(inPeriod),
        timelineOf(period, own),
        db
          .select({ id: integrations.id, name: integrations.name, ...totals })
          .from(agentRequests)
          .innerJoin(integrations, eq(integrations.id, agentRequests.integrationId))
          .where(inPeriod)
          .groupBy(integrations.id)
          .orderBy(desc(count()), integrations.name),
        db
          .select({
            message: sql<string>`${agentRequests.error}`,
            count: count(),
            lastAt: max(agentRequests.createdAt)
          })
          .from(agentRequests)
          .where(and(inPeriod, isNotNull(agentRequests.error)))
          .groupBy(agentRequests.error)
          .orderBy(desc(count()), agentRequests.error)
          .limit(ERRORS_SHOWN)
      ]);
      if (!agent) throw new AppError("AGENT_NOT_FOUND");
      if (!now || !sums) throw new Error("Totals always have a row");

      return {
        ...now,
        totals: sums,
        timeline,
        integrations: byIntegration,
        errors
      };
    },

    /** All agents together: the last 24 hours, and the last week by the day. */
    async overall() {
      const inDay = gte(agentRequests.createdAt, periodOf(1).from);
      const latest = db
        .select({
          agentId: agentRequests.agentId,
          status: agentRequests.status,
          error: agentRequests.error,
          place:
            sql<number>`row_number() over (partition by ${agentRequests.agentId} order by ${agentRequests.createdAt} desc)`.as(
              "place"
            )
        })
        .from(agentRequests)
        .where(and(inDay, inArray(agentRequests.status, ["DONE", "FAILED"])))
        .as("latest");
      const [[now], [day], week, byAgent, failing] = await Promise.all([
        db.select({ running }).from(agentRequests).where(inDay),
        db.select(totals).from(agentRequests).where(inDay),
        timelineOf(periodOf(7)),
        db
          .select({ agentId: agentRequests.agentId, ...totals })
          .from(agentRequests)
          .where(and(inDay, isNotNull(agentRequests.agentId)))
          .groupBy(agentRequests.agentId),
        db
          .select({
            agentId: latest.agentId,
            error: sql<string>`coalesce((array_agg(${latest.error} order by ${latest.place}))[1], '')`
          })
          .from(latest)
          .where(lte(latest.place, FAILURES_IN_ROW))
          .groupBy(latest.agentId)
          .having(sql`count(*) = ${FAILURES_IN_ROW} and bool_and(${latest.status} = 'FAILED')`)
      ]);
      if (!now || !day) throw new Error("Totals always have a row");
      const agents: AgentPulse[] = byAgent.flatMap(({ agentId, ...usage }) =>
        agentId
          ? [{ agentId, ...usage, failingWith: failing.find((agent) => agent.agentId === agentId)?.error ?? null }]
          : []
      );
      return { running: now.running, day, week, agents };
    },

    requests: (input: z.output<typeof agentRequestListSchema>) =>
      listRequests(db, eq(agentRequests.agentId, input.id), input),

    /** For the list of agents. Those nobody has asked are left out. */
    async usage(): Promise<AgentUsageSummary[]> {
      const rows = await db
        .select({ agentId: agentRequests.agentId, requests: count(), running })
        .from(agentRequests)
        .where(and(isNotNull(agentRequests.agentId), gte(agentRequests.createdAt, periodOf(AGENT_USAGE_DAYS).from)))
        .groupBy(agentRequests.agentId);
      return rows.flatMap(({ agentId, ...usage }) => (agentId ? [{ agentId, ...usage }] : []));
    }
  };
}

export type AgentStatisticsService = ReturnType<typeof createAgentStatisticsService>;
