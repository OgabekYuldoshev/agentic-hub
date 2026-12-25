import type {
  AiModelPurpose,
  AiTryEvent,
  aiModelCreateSchema,
  aiModelTrySchema,
  aiModelUpdateSchema
} from "@agentic-hub/contracts";
import { type Database, schema, type Transaction } from "@agentic-hub/db";
import type { EmbeddingModel, LanguageModel } from "ai";
import { asc, eq } from "drizzle-orm";
import type { z } from "zod";

import type { Actor } from "../../core/actor.ts";
import { recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import type { SecretBox } from "../../core/secret-box.ts";
import { accessOf } from "./ai-providers.service.ts";
import { embeddingModel, languageModel } from "./provider-client.ts";
import { streamAnswer } from "./stream-answer.ts";

const { agents, agentTools, aiModels, aiProviders, knowledgeSettings } = schema;

/** Reasoning counts too, and a small local model may reason for long */
const TRY_MAX_TOKENS = 4096;

type TryInput = z.output<typeof aiModelTrySchema>;

export interface AiModelView {
  id: string;
  name: string;
  purpose: AiModelPurpose;
  modelId: string;
  contextWindow: number | null;
  supportsTools: boolean;
  supportsVision: boolean;
  isActive: boolean;
  createdAt: Date;
  provider: { id: string; name: string; isExternal: boolean; isActive: boolean };
}

export interface ResolvedModel {
  model: LanguageModel;
  profile: typeof aiModels.$inferSelect;
  /** What is sent to it leaves the ministry's network */
  isExternal: boolean;
}

/** Agents that have tools would stop answering. */
async function requireNoTools(tx: Transaction, modelId: string): Promise<void> {
  const users = await tx
    .selectDistinct({ name: agents.name })
    .from(agents)
    .innerJoin(agentTools, eq(agentTools.agentId, agents.id))
    .where(eq(agents.modelId, modelId))
    .limit(3);
  if (users.length > 0)
    throw new AppError("AI_MODEL_TOOLS_IN_USE", {
      field: "supportsTools",
      detail: users.map(({ name }) => name).join(", ")
    });
}

function explainViolation(error: unknown): never {
  const constraint = violatedConstraint(error);
  if (constraint === "ai_models_name_key") throw new AppError("AI_MODEL_NAME_TAKEN", { field: "name" });
  if (constraint === "ai_models_provider_id_ai_providers_id_fk")
    throw new AppError("AI_PROVIDER_NOT_FOUND", { field: "providerId" });
  throw error;
}

export function createAiModelsService(db: Database, secrets: SecretBox) {
  const selectViews = () =>
    db
      .select({
        id: aiModels.id,
        name: aiModels.name,
        purpose: aiModels.purpose,
        modelId: aiModels.modelId,
        contextWindow: aiModels.contextWindow,
        supportsTools: aiModels.supportsTools,
        supportsVision: aiModels.supportsVision,
        isActive: aiModels.isActive,
        createdAt: aiModels.createdAt,
        provider: {
          id: aiProviders.id,
          name: aiProviders.name,
          isExternal: aiProviders.isExternal,
          isActive: aiProviders.isActive
        }
      })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId));

  async function get(id: string): Promise<AiModelView> {
    const [view] = await selectViews().where(eq(aiModels.id, id));
    if (!view) throw new AppError("AI_MODEL_NOT_FOUND");
    return view;
  }

  async function lockModel(tx: Transaction, id: string) {
    const [model] = await tx.select().from(aiModels).where(eq(aiModels.id, id)).for("update");
    if (!model) throw new AppError("AI_MODEL_NOT_FOUND");
    return { model, entity: { type: "AiModel" as const, id, label: model.name } };
  }

  /** The vectors of all documents depend on it, so it may neither go nor become another model unnoticed. */
  async function requireNotForKnowledge(tx: Transaction, id: string, field?: string): Promise<void> {
    const used = await tx.$count(knowledgeSettings, eq(knowledgeSettings.embeddingModelId, id));
    if (used > 0) throw new AppError("KNOWLEDGE_MODEL_IN_USE", { field });
  }

  /** Refuses switched-off models and never falls back to another, which could send data meant for a local one outside. */
  async function find(id: string, purpose: AiModelPurpose) {
    const [row] = await db
      .select({ profile: aiModels, provider: aiProviders })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .where(eq(aiModels.id, id));
    if (!row) throw new AppError("AI_MODEL_NOT_FOUND");
    const { profile, provider } = row;
    if (profile.purpose !== purpose) throw new AppError("AI_MODEL_WRONG_PURPOSE");
    if (!profile.isActive || !provider.isActive) throw new AppError("AI_MODEL_DISABLED");
    return { profile, access: accessOf(secrets, provider), isExternal: provider.isExternal };
  }

  /** A model that answers, ready for the AI SDK. With `resolveEmbedding` the only way to a model. */
  async function resolve(id: string): Promise<ResolvedModel> {
    const { profile, access, isExternal } = await find(id, "CHAT");
    return { model: languageModel(access, profile.modelId), profile, isExternal };
  }

  /** The model that turns documents into vectors. It must stand inside the network. */
  async function resolveEmbedding(id: string): Promise<{ model: EmbeddingModel; modelId: string }> {
    const { profile, access, isExternal } = await find(id, "EMBEDDING");
    if (isExternal) throw new AppError("KNOWLEDGE_MODEL_EXTERNAL");
    return { model: embeddingModel(access, profile.modelId), modelId: profile.modelId };
  }

  return {
    resolve,
    resolveEmbedding,

    /** All of them: there are only a few. */
    list: (): Promise<AiModelView[]> => selectViews().orderBy(asc(aiModels.name)),

    async create(actor: Actor, input: z.output<typeof aiModelCreateSchema>): Promise<AiModelView> {
      const id = await db
        .transaction(async (tx) => {
          const [model] = await tx.insert(aiModels).values(input).returning({ id: aiModels.id });
          if (!model) throw new Error("The model was not created");
          await recordAudit(tx, actor, {
            action: "AI_MODEL_CREATED",
            entity: { type: "AiModel", id: model.id, label: input.name },
            details: input
          });
          return model.id;
        })
        .catch(explainViolation);
      return get(id);
    },

    async update(actor: Actor, { id, ...changes }: z.output<typeof aiModelUpdateSchema>): Promise<AiModelView> {
      await db
        .transaction(async (tx) => {
          const { model, entity } = await lockModel(tx, id);
          if (changes.modelId !== model.modelId) await requireNotForKnowledge(tx, id, "modelId");
          if (model.supportsTools && !changes.supportsTools) await requireNoTools(tx, id);
          await tx.update(aiModels).set(changes).where(eq(aiModels.id, id));
          await recordAudit(tx, actor, { action: "AI_MODEL_UPDATED", entity, details: changes });
        })
        .catch(explainViolation);
      return get(id);
    },

    async remove(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { model, entity } = await lockModel(tx, id);
        const users = await tx.select({ name: agents.name }).from(agents).where(eq(agents.modelId, id)).limit(3);
        if (users.length > 0)
          throw new AppError("AI_MODEL_IN_USE", { detail: users.map(({ name }) => name).join(", ") });
        await requireNotForKnowledge(tx, id);
        await tx.delete(aiModels).where(eq(aiModels.id, id));
        await recordAudit(tx, actor, { action: "AI_MODEL_DELETED", entity, details: { modelId: model.modelId } });
      });
    },

    /** The next question of a conversation, answered as a stream. Nothing of it is stored. */
    async try({ id, ...conversation }: TryInput, signal: AbortSignal | undefined): Promise<AsyncIterable<AiTryEvent>> {
      const { model } = await resolve(id);
      return streamAnswer(model, { ...conversation, maxOutputTokens: TRY_MAX_TOKENS }, signal);
    }
  };
}

export type AiModelsService = ReturnType<typeof createAiModelsService>;
