import {
  aiModelCreateSchema,
  aiModelTrySchema,
  aiModelUpdateSchema,
  aiProviderCreateSchema,
  aiProviderUpdateSchema,
  idSchema
} from "@agentic-hub/contracts";
import { z } from "zod";

import { permitted, router } from "../../trpc/init.ts";

const byId = z.object({ id: idSchema });

const providersRouter = router({
  list: permitted("AI_MODEL_READ").query(({ ctx }) => ctx.services.aiProviders.list()),
  create: permitted("AI_MODEL_MANAGE")
    .input(aiProviderCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.aiProviders.create(ctx.actor, input)),
  update: permitted("AI_MODEL_MANAGE")
    .input(aiProviderUpdateSchema)
    .mutation(({ ctx, input }) => ctx.services.aiProviders.update(ctx.actor, input)),
  remove: permitted("AI_MODEL_MANAGE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.aiProviders.remove(ctx.actor, input.id)),
  availableModels: permitted("AI_MODEL_MANAGE")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.aiProviders.availableModels(input.id))
});

const modelsRouter = router({
  /** Whoever makes agents chooses a model for them */
  list: permitted({ anyOf: ["AI_MODEL_READ", "AGENT_MANAGE"] }).query(({ ctx }) => ctx.services.aiModels.list()),
  create: permitted("AI_MODEL_MANAGE")
    .input(aiModelCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.aiModels.create(ctx.actor, input)),
  update: permitted("AI_MODEL_MANAGE")
    .input(aiModelUpdateSchema)
    .mutation(({ ctx, input }) => ctx.services.aiModels.update(ctx.actor, input)),
  remove: permitted("AI_MODEL_MANAGE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.aiModels.remove(ctx.actor, input.id)),
  /** Streams: call it through the client's streaming link. A mutation, because it costs tokens. */
  try: permitted("AI_MODEL_MANAGE")
    .input(aiModelTrySchema)
    .mutation(({ ctx, input, signal }) => ctx.services.aiModels.try(input, signal))
});

export const aiRouter = router({ providers: providersRouter, models: modelsRouter });
