import { schema, type Transaction } from "@agentic-hub/db";
import { and, asc, eq, inArray } from "drizzle-orm";

import { type Actor, requireHolds } from "../../core/actor.ts";
import { diff } from "../../core/audit.ts";
import { AppError } from "../../core/errors.ts";

const { agentTools, tools, toolServers } = schema;

const field = "toolIds";

/** What decides whether an agent may have a tool. */
export interface ToolLimits {
  title: string;
  access: "READ" | "WRITE";
  isExternal: boolean;
  internalOnly: boolean;
}

export const limitColumns = {
  title: tools.title,
  access: tools.access,
  isExternal: toolServers.isExternal,
  internalOnly: toolServers.internalOnly
};

/**
 * Data must not leave the network through an agent in either direction: internal systems answer only agents that stay
 * inside, and those agents, who may read internal documents, ask nobody outside.
 */
export function checkTools(ids: string[], found: ToolLimits[], agent: { internalOnly: boolean }): void {
  if (found.length < ids.length) throw new AppError("TOOL_NOT_FOUND", { field });
  const refuse = (code: ConstructorParameters<typeof AppError>[0], refused: ToolLimits[]) => {
    if (refused.length > 0) throw new AppError(code, { field, detail: refused.map(({ title }) => title).join(", ") });
  };
  refuse(
    "TOOL_CHANGES_DATA",
    found.filter(({ access }) => access !== "READ")
  );
  refuse(
    "TOOL_NEEDS_INTERNAL_AGENT",
    found.filter(({ internalOnly }) => internalOnly && !agent.internalOnly)
  );
  refuse(
    "TOOL_OUTSIDE_NETWORK",
    found.filter(({ isExternal }) => isExternal && agent.internalOnly)
  );
}

/** Saves what the agent may call. The systems are locked, so that none changes sides in between. */
export async function attachTools(
  tx: Transaction,
  actor: Actor,
  agent: { id: string; internalOnly: boolean },
  ids: string[]
): Promise<void> {
  const attached = await tx.select({ id: agentTools.toolId }).from(agentTools).where(eq(agentTools.agentId, agent.id));
  const change = diff(
    attached.map(({ id }) => id),
    ids
  );
  // Through an agent one reads what the system answers
  if (change.added.length > 0) requireHolds(actor, ["TOOL_READ"]);
  const found = await tx
    .select(limitColumns)
    .from(tools)
    .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
    .where(inArray(tools.id, ids))
    .orderBy(asc(tools.id))
    .for("share");
  checkTools(ids, found, agent);
  if (change.removed.length > 0)
    await tx
      .delete(agentTools)
      .where(and(eq(agentTools.agentId, agent.id), inArray(agentTools.toolId, change.removed)));
  if (change.added.length > 0)
    await tx.insert(agentTools).values(change.added.map((toolId) => ({ agentId: agent.id, toolId })));
}
