import {
  idSchema,
  knowledgeBaseCreateSchema,
  knowledgeBaseListSchema,
  knowledgeBaseUpdateSchema,
  knowledgeContentSchema,
  knowledgeDocumentListSchema,
  knowledgePassageListSchema,
  knowledgeSearchSchema
} from "@agentic-hub/contracts";
import { z } from "zod";

import { permitted, router } from "../../trpc/init.ts";
import { documentForm } from "./document-form.ts";

const byId = z.object({ id: idSchema });

export const knowledgeRouter = router({
  bases: router({
    list: permitted("KNOWLEDGE_READ")
      .input(knowledgeBaseListSchema)
      .query(({ ctx, input }) => ctx.services.knowledge.listBases(input)),
    /** Every base by name, for choosing. */
    options: permitted("KNOWLEDGE_READ").query(({ ctx }) => ctx.services.knowledge.baseOptions()),
    get: permitted("KNOWLEDGE_READ")
      .input(byId)
      .query(({ ctx, input }) => ctx.services.knowledge.getBase(input.id)),
    create: permitted("KNOWLEDGE_MANAGE")
      .input(knowledgeBaseCreateSchema)
      .mutation(({ ctx, input }) => ctx.services.knowledge.createBase(ctx.actor, input)),
    update: permitted("KNOWLEDGE_MANAGE")
      .input(knowledgeBaseUpdateSchema)
      .mutation(({ ctx, input }) => ctx.services.knowledge.updateBase(ctx.actor, input)),
    remove: permitted("KNOWLEDGE_MANAGE")
      .input(byId)
      .mutation(({ ctx, input }) => ctx.services.knowledge.removeBase(ctx.actor, input.id))
  }),
  /** The model all bases are searched with. Chosen by whoever manages the AI models */
  model: router({
    get: permitted({ anyOf: ["KNOWLEDGE_READ", "AI_MODEL_READ"] }).query(({ ctx }) =>
      ctx.services.knowledgeModel.get()
    ),
    impact: permitted("AI_MODEL_MANAGE")
      .input(byId)
      .query(({ ctx, input }) => ctx.services.knowledgeModel.impact(input.id)),
    choose: permitted("AI_MODEL_MANAGE")
      .input(byId)
      .mutation(async ({ ctx, input }) => {
        await ctx.services.knowledgeModel.choose(ctx.actor, input.id);
        ctx.services.knowledgeIndexer.wake();
      })
  }),
  /** Downloads go through `GET /api/knowledge-documents/:id`. */
  documents: router({
    list: permitted("KNOWLEDGE_READ")
      .input(knowledgeDocumentListSchema)
      .query(({ ctx, input }) => ctx.services.knowledge.listDocuments(input)),
    get: permitted("KNOWLEDGE_READ")
      .input(byId)
      .query(({ ctx, input }) => ctx.services.knowledge.getDocument(input.id)),
    /** The document as its author made it. */
    content: permitted("KNOWLEDGE_READ")
      .input(knowledgeContentSchema)
      .query(({ ctx, input }) => ctx.services.knowledge.getContent(input)),
    /** The pieces it is searched by. */
    passages: permitted("KNOWLEDGE_READ")
      .input(knowledgePassageListSchema)
      .query(({ ctx, input }) => ctx.services.knowledge.listPassages(input)),
    upload: permitted("KNOWLEDGE_MANAGE")
      .input(documentForm)
      .mutation(({ ctx, input }) => ctx.services.knowledge.addDocument(ctx.actor, input)),
    /** Processes a failed document once more. */
    retry: permitted("KNOWLEDGE_MANAGE")
      .input(byId)
      .mutation(({ ctx, input }) => ctx.services.knowledge.retryDocument(input.id)),
    remove: permitted("KNOWLEDGE_MANAGE")
      .input(byId)
      .mutation(({ ctx, input }) => ctx.services.knowledge.removeDocument(ctx.actor, input.id))
  }),
  search: permitted("KNOWLEDGE_READ")
    .input(knowledgeSearchSchema)
    .query(({ ctx, input, signal }) => ctx.services.knowledge.search(input, signal))
});
