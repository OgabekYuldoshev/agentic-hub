import {
  idSchema,
  integrationAgentsSchema,
  integrationCreateSchema,
  integrationKeyCreateSchema,
  integrationReportSchema,
  integrationRequestListSchema,
  integrationUpdateSchema
} from "@adliya/contracts";
import { z } from "zod";

import { permitted, router } from "../../trpc/init.ts";

const byId = z.object({ id: idSchema });

export const integrationsRouter = router({
  list: permitted("INTEGRATION_READ").query(({ ctx }) => ctx.services.integrations.list()),
  get: permitted("INTEGRATION_READ")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.integrations.get(input.id)),
  create: permitted("INTEGRATION_MANAGE")
    .input(integrationCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.integrations.create(ctx.actor, input)),
  update: permitted("INTEGRATION_MANAGE")
    .input(integrationUpdateSchema)
    .mutation(({ ctx, input }) => ctx.services.integrations.update(ctx.actor, input)),
  remove: permitted("INTEGRATION_MANAGE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.integrations.remove(ctx.actor, input.id)),
  agentOptions: permitted(["INTEGRATION_MANAGE", "AGENT_READ"]).query(({ ctx }) =>
    ctx.services.integrations.agentOptions()
  ),
  setAgents: permitted("INTEGRATION_MANAGE")
    .input(integrationAgentsSchema)
    .mutation(({ ctx, input }) => ctx.services.integrations.setAgents(ctx.actor, input)),
  createKey: permitted("INTEGRATION_MANAGE")
    .input(integrationKeyCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.integrations.createKey(ctx.actor, input)),
  removeKey: permitted("INTEGRATION_MANAGE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.integrations.removeKey(ctx.actor, input.id)),
  report: permitted("INTEGRATION_READ")
    .input(integrationReportSchema)
    .query(({ ctx, input }) => ctx.services.integrations.report(input)),
  requests: permitted("INTEGRATION_READ")
    .input(integrationRequestListSchema)
    .query(({ ctx, input }) => ctx.services.integrations.requests(input))
});
