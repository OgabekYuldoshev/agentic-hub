import {
  idSchema,
  knowledgeBaseCreateSchema,
  knowledgeBaseListSchema,
  knowledgeBaseUpdateSchema,
  knowledgeDocumentListSchema,
  knowledgeSearchSchema
} from "@adliya/contracts";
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
  /** Downloads go through `GET /api/knowledge-documents/:id`. */
  documents: router({
    list: permitted("KNOWLEDGE_READ")
      .input(knowledgeDocumentListSchema)
      .query(({ ctx, input }) => ctx.services.knowledge.listDocuments(input)),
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
