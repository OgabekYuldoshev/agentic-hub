import { type Database, schema, type Transaction } from "@agentic-hub/db";
import type { QdrantClient } from "@qdrant/js-client-rest";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { Logger } from "pino";

import type { Actor } from "../../core/actor.ts";
import { recordAudit } from "../../core/audit.ts";
import type { Env } from "../../core/env.ts";
import { AppError } from "../../core/errors.ts";
import type { AiModelsService } from "../ai/ai-models.service.ts";
import { describeFailure } from "../ai/provider-client.ts";
import { createEmbedder, type Embedder } from "./embedder.ts";
import { collectionName, createVectorIndex, type VectorIndex } from "./vector-index.ts";

const { aiModels, aiProviders, knowledgeDocuments, knowledgeSettings } = schema;

/** Back into the queue, as if just uploaded. */
export const REQUEUED = { status: "QUEUED", attempts: 0, error: null, runId: null, runAt: sql`now()` } as const;

/** The chosen model and the vectors it has made: one is of no use without the other. */
export interface CurrentModel {
  embed: Embedder;
  index: VectorIndex;
}

export interface KnowledgeModelView {
  id: string;
  name: string;
  /** Switched off, or its provider is: documents wait and nothing is found */
  isActive: boolean;
}

interface Dependencies {
  db: Database;
  aiModels: Pick<AiModelsService, "resolveEmbedding">;
  qdrant: QdrantClient;
  env: Pick<Env, "KNOWLEDGE_COLLECTION">;
  logger: Logger;
}

/** Which model turns documents and questions into vectors. One for all bases, chosen by an administrator. */
export function createKnowledgeModel({ db, aiModels: models, qdrant, env, logger }: Dependencies) {
  const indexes = new Map<string, VectorIndex>();
  const indexOf = (name: string): VectorIndex => {
    const index = indexes.get(name) ?? createVectorIndex(qdrant, name);
    indexes.set(name, index);
    return index;
  };
  const collectionOf = (modelId: string) => collectionName(env.KNOWLEDGE_COLLECTION, modelId);

  /** Whatever is not in this collection has to be processed again. */
  const outside = (collection: string) =>
    and(
      inArray(knowledgeDocuments.status, ["READY", "PROCESSING"]),
      sql`${knowledgeDocuments.indexedIn} is distinct from ${collection}`
    );

  async function get(): Promise<KnowledgeModelView | null> {
    const [row] = await db
      .select({ id: aiModels.id, name: aiModels.name, model: aiModels.isActive, provider: aiProviders.isActive })
      .from(knowledgeSettings)
      .innerJoin(aiModels, eq(aiModels.id, knowledgeSettings.embeddingModelId))
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId));
    return row ? { id: row.id, name: row.name, isActive: row.model && row.provider } : null;
  }

  /** Locked against changes until the choice is saved: the model stays inside the network and stays what it is. */
  async function lockCandidate(tx: Transaction, id: string) {
    const [found] = await tx
      .select({ model: aiModels, isExternal: aiProviders.isExternal })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .where(eq(aiModels.id, id))
      .for("share");
    if (!found) throw new AppError("AI_MODEL_NOT_FOUND");
    if (found.model.purpose !== "EMBEDDING") throw new AppError("AI_MODEL_WRONG_PURPOSE");
    if (found.isExternal) throw new AppError("KNOWLEDGE_MODEL_EXTERNAL");
    return found.model;
  }

  return {
    get,
    indexOf,

    /** Read on every use: a change takes effect at once, in every instance. */
    async current(): Promise<CurrentModel> {
      const [settings] = await db.select().from(knowledgeSettings);
      if (!settings) throw new AppError("KNOWLEDGE_MODEL_NOT_SET");
      const { model, modelId } = await models.resolveEmbedding(settings.embeddingModelId);
      return { embed: createEmbedder(model), index: indexOf(collectionOf(modelId)) };
    },

    /** How many documents would be processed again with this model. */
    async impact(id: string): Promise<{ documents: number }> {
      const [model] = await db.select().from(aiModels).where(eq(aiModels.id, id));
      if (!model) throw new AppError("AI_MODEL_NOT_FOUND");
      const [row] = await db
        .select({ documents: count() })
        .from(knowledgeDocuments)
        .where(outside(collectionOf(model.modelId)));
      return { documents: row?.documents ?? 0 };
    },

    async choose(actor: Actor, id: string): Promise<void> {
      // Found out now rather than after every document has left the search
      const candidate = await models.resolveEmbedding(id);
      await createEmbedder(candidate.model)(["Sinov"]).catch((error: unknown) => {
        throw new AppError("AI_UNAVAILABLE", { detail: describeFailure(error) });
      });

      const abandoned = await db.transaction(async (tx) => {
        const model = await lockCandidate(tx, id);
        // Two administrators at once: the second waits, and sees what the first has chosen
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('knowledge_settings'))`);
        const [before] = await tx
          .select({ modelId: aiModels.modelId })
          .from(knowledgeSettings)
          .innerJoin(aiModels, eq(aiModels.id, knowledgeSettings.embeddingModelId));
        await tx
          .insert(knowledgeSettings)
          .values({ embeddingModelId: id })
          .onConflictDoUpdate({ target: knowledgeSettings.id, set: { embeddingModelId: id, updatedAt: new Date() } });
        const collection = collectionOf(model.modelId);
        // Without its `runId` a worker busy with a document cannot finish it with the old model
        const requeued = await tx
          .update(knowledgeDocuments)
          .set(REQUEUED)
          .where(outside(collection))
          .returning({ id: knowledgeDocuments.id });
        await recordAudit(tx, actor, {
          action: "KNOWLEDGE_MODEL_CHANGED",
          entity: { type: "AiModel", id, label: model.name },
          details: { modelId: model.modelId, before: before?.modelId ?? null, documents: requeued.length }
        });
        const old = before && collectionOf(before.modelId);
        return old !== collection ? old : undefined;
      });
      if (abandoned)
        await indexOf(abandoned)
          .drop()
          .catch((err: unknown) =>
            logger.warn({ err, collection: abandoned }, "The vectors of the old model are left")
          );
    }
  };
}

export type KnowledgeModel = ReturnType<typeof createKnowledgeModel>;
