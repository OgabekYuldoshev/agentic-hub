import type { AiTryEvent, aiModelCreateSchema, aiModelTrySchema, aiModelUpdateSchema } from "@adliya/contracts";
import { type Database, schema, type Transaction } from "@adliya/db";
import { type LanguageModel, streamText } from "ai";
import { asc, eq } from "drizzle-orm";
import type { z } from "zod";

import type { Actor } from "../../core/actor.ts";
import { recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import type { SecretBox } from "../../core/secret-box.ts";
import { accessOf } from "./ai-providers.service.ts";
import { describeFailure, languageModel } from "./provider-client.ts";

const { agents, aiModels, aiProviders } = schema;

/** Reasoning counts too, and a small local model may reason for long */
const TRY_MAX_TOKENS = 4096;
/** A local server may first have to load the model into memory */
const TRY_TIMEOUT_MS = 180_000;

type TryInput = z.output<typeof aiModelTrySchema>;

export interface AiModelView {
  id: string;
  name: string;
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

  /**
   * A model profile ready for the AI SDK. The only way to a model: it refuses switched-off ones and never falls back
   * to another, which could send data meant for a local model outside.
   */
  async function resolve(id: string): Promise<ResolvedModel> {
    const [row] = await db
      .select({ profile: aiModels, provider: aiProviders })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiProviders.id, aiModels.providerId))
      .where(eq(aiModels.id, id));
    if (!row) throw new AppError("AI_MODEL_NOT_FOUND");
    const { profile, provider } = row;
    if (!profile.isActive || !provider.isActive) throw new AppError("AI_MODEL_DISABLED");
    return {
      model: languageModel(accessOf(secrets, provider), profile.modelId),
      profile,
      isExternal: provider.isExternal
    };
  }

  return {
    resolve,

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
          const { entity } = await lockModel(tx, id);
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
        await tx.delete(aiModels).where(eq(aiModels.id, id));
        await recordAudit(tx, actor, { action: "AI_MODEL_DELETED", entity, details: { modelId: model.modelId } });
      });
    },

    /** The next question of a conversation, answered as a stream. Nothing of it is stored. */
    async try({ id, ...conversation }: TryInput, signal: AbortSignal | undefined): Promise<AsyncIterable<AiTryEvent>> {
      const { model } = await resolve(id);
      return answer(model, conversation, signal);
    }
  };
}

async function* answer(
  model: LanguageModel,
  { instructions, history, prompt }: Omit<TryInput, "id">,
  signal: AbortSignal | undefined
): AsyncGenerator<AiTryEvent, void> {
  const startedAt = performance.now();
  const elapsed = () => Math.round(performance.now() - startedAt);
  let firstTextMs: number | null = null;
  let thinking = false;

  const result = streamText({
    model,
    instructions: instructions || undefined,
    messages: [
      ...history.flatMap((turn) => [
        { role: "user" as const, content: turn.prompt },
        { role: "assistant" as const, content: turn.answer }
      ]),
      { role: "user", content: prompt }
    ],
    maxOutputTokens: TRY_MAX_TOKENS,
    // The administrator wants to see the first failure, not wait for repeats of it
    maxRetries: 0,
    timeout: TRY_TIMEOUT_MS,
    abortSignal: signal,
    // Failures arrive as parts of the stream below; the default handler would also print them
    onError: () => undefined
  });

  for await (const part of result.stream) {
    switch (part.type) {
      case "reasoning-delta":
        if (!thinking) yield { type: "thinking" };
        thinking = true;
        break;
      case "text-delta":
        firstTextMs ??= elapsed();
        yield { type: "text", text: part.text };
        break;
      case "finish":
        yield {
          type: "done",
          truncated: part.finishReason === "length",
          inputTokens: part.totalUsage.inputTokens ?? null,
          outputTokens: part.totalUsage.outputTokens ?? null,
          firstTextMs,
          totalMs: elapsed()
        };
        break;
      case "error":
        yield { type: "error", message: `AI server bilan ishlab bo'lmadi: ${describeFailure(part.error)}` };
        return;
      case "abort":
        // Stopped by the reader: nobody is left to tell. Otherwise it was the time limit
        if (!signal?.aborted) yield { type: "error", message: "Model belgilangan vaqtda javob bermadi" };
        return;
      default:
        break;
    }
  }
}

export type AiModelsService = ReturnType<typeof createAiModelsService>;
