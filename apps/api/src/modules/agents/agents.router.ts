import {
  agentConfigureSchema,
  agentCreateSchema,
  agentListSchema,
  agentTrySchema,
  agentUpdateSchema,
  idSchema
} from "@adliya/contracts";
import { z } from "zod";

import { permitted, router, signedIn } from "../../trpc/init.ts";

const byId = z.object({ id: idSchema });

export const agentsRouter = router({
  /** For everybody: the agents their roles open to them. */
  mine: signedIn.query(({ ctx }) => ctx.services.agents.openTo(ctx.actor)),
  list: permitted("AGENT_READ")
    .input(agentListSchema)
    .query(({ ctx, input }) => ctx.services.agents.list(input)),
  get: permitted("AGENT_READ")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.agents.get(input.id)),
  history: permitted("AGENT_READ")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.agents.history(input.id)),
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
    .mutation(({ ctx, input, signal }) => ctx.services.agents.try(input, signal)),
  remove: permitted("AGENT_MANAGE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.agents.remove(ctx.actor, input.id))
});
