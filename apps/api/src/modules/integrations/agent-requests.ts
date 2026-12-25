import type { AgentRequestStatus, agentRequestListSchema, Page } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import type { z } from "zod";

const { agentRequests, integrations } = schema;

export interface AgentRequestView {
  id: string;
  agentName: string;
  integrationName: string;
  status: AgentRequestStatus;
  error: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  toolCalls: number;
  totalMs: number | null;
  createdAt: Date;
}

/** The questions of an integration or an agent one by one, newest first. */
export async function listRequests(
  db: Database,
  owner: SQL,
  { page, size, status }: z.output<typeof agentRequestListSchema>
): Promise<Page<AgentRequestView>> {
  const where = and(owner, status && eq(agentRequests.status, status));
  const [items, total] = await Promise.all([
    db
      .select({
        id: agentRequests.id,
        agentName: agentRequests.agentName,
        integrationName: integrations.name,
        status: agentRequests.status,
        error: agentRequests.error,
        inputTokens: agentRequests.inputTokens,
        outputTokens: agentRequests.outputTokens,
        toolCalls: agentRequests.toolCalls,
        totalMs: agentRequests.totalMs,
        createdAt: agentRequests.createdAt
      })
      .from(agentRequests)
      .innerJoin(integrations, eq(integrations.id, agentRequests.integrationId))
      .where(where)
      .orderBy(desc(agentRequests.createdAt), asc(agentRequests.id))
      .limit(size)
      .offset((page - 1) * size),
    db.$count(agentRequests, where)
  ]);
  return { items, total, page, size };
}
