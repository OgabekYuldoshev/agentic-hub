import {
  agentConfigureSchema,
  agentCreateSchema,
  agentListSchema,
  agentRequestListSchema,
  agentStatisticsSchema,
  agentTrySchema,
  agentUpdateSchema,
  idSchema
} from "@agentic-hub/contracts";
import { z } from "zod";

import { permitted, router } from "../../trpc/init.ts";

const byId = z.object({ id: idSchema });

export const agentsRouter = router({
  /** The agents ready for work, for whoever may use them. */
  available: permitted("AGENT_USE").query(({ ctx }) => ctx.services.agents.available()),
  list: permitted("AGENT_READ")
    .input(agentListSchema)
    .query(({ ctx, input }) => ctx.services.agents.list(input)),
  get: permitted("AGENT_READ")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.agents.get(input.id)),
  history: permitted("AGENT_READ")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.agents.history(input.id)),
  statistics: permitted("AGENT_READ")
    .input(agentStatisticsSchema)
    .query(({ ctx, input }) => ctx.services.agentStatistics.get(input)),
  requests: permitted("AGENT_READ")
    .input(agentRequestListSchema)
    .query(({ ctx, input }) => ctx.services.agentStatistics.requests(input)),
  usage: permitted("AGENT_READ").query(({ ctx }) => ctx.services.agentStatistics.usage()),
  create: permitted("AGENT_MANAGE")
    .input(agentCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.agents.create(ctx.actor, input)),
  update: permitted("AGENT_MANAGE")
    .input(agentUpdateSchema)
    .mutation(({ ctx, input }) => ctx.services.agents.update(ctx.actor, input)),
  configure: permitted("AGENT_MANAGE")
    .input(agentConfigureSchema)
    .mutation(({ ctx, input }) => ctx.services.agents.configure(ctx.actor, input)),
  /** Streams: call it through the client's streaming link. */
  try: permitted("AGENT_MANAGE")
    .input(agentTrySchema)
    .mutation(({ ctx, input, signal }) => ctx.services.agents.try(ctx.actor, input, signal)),
  remove: permitted("AGENT_MANAGE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.agents.remove(ctx.actor, input.id))
});
