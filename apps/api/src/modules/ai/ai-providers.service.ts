import { randomUUID } from "node:crypto";
import type { AiProviderKind, aiProviderCreateSchema, aiProviderUpdateSchema } from "@adliya/contracts";
import { type Database, schema, type Transaction } from "@adliya/db";
import { and, asc, count, eq, getTableColumns } from "drizzle-orm";
import type { z } from "zod";

import type { Actor } from "../../core/actor.ts";
import { recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import type { SecretBox } from "../../core/secret-box.ts";
import { listProviderModels, type ProviderAccess } from "./provider-client.ts";

const { agents, aiModels, aiProviders, knowledgeSettings } = schema;

type ProviderRow = typeof aiProviders.$inferSelect;

export interface AiProviderView {
  id: string;
  name: string;
  kind: AiProviderKind;
  baseUrl: string | null;
  /** The key itself never leaves the server */
  hasKey: boolean;
  isExternal: boolean;
  isActive: boolean;
  modelCount: number;
  createdAt: Date;
}

/** Opens the saved key of a provider, for a call to it. */
export function accessOf(secrets: SecretBox, provider: ProviderRow): ProviderAccess {
  const { id, kind, baseUrl, apiKeySealed } = provider;
  if (apiKeySealed === null) return { kind, baseUrl, apiKey: null };
  const apiKey = secrets.open(apiKeySealed, id);
  if (apiKey === null) throw new AppError("AI_KEY_UNREADABLE");
  return { kind, baseUrl, apiKey };
}

const originOf = (url: string | null) => (url === null ? null : new URL(url).origin);

/** Claude is a cloud service whatever the form says. */
const leavesNetwork = (kind: AiProviderKind, isExternal: boolean) => kind === "anthropic" || isExternal;

function explainTakenName(error: unknown): never {
  if (violatedConstraint(error) === "ai_providers_name_key")
    throw new AppError("AI_PROVIDER_NAME_TAKEN", { field: "name" });
  throw error;
}

/** An agent that must stay inside the network would otherwise start sending its questions out. */
async function requireNoInternalAgents(tx: Transaction, providerId: string): Promise<void> {
  const users = await tx
    .select({ name: agents.name })
    .from(agents)
    .innerJoin(aiModels, eq(aiModels.id, agents.modelId))
    .where(and(eq(aiModels.providerId, providerId), eq(agents.internalOnly, true)))
    .limit(3);
  if (users.length > 0)
    throw new AppError("AI_PROVIDER_USED_INTERNALLY", {
      field: "isExternal",
      detail: users.map(({ name }) => name).join(", ")
    });
}

/** Every document of the knowledge bases passes through their model. */
async function requireNoKnowledgeModel(tx: Transaction, providerId: string): Promise<void> {
  const [used] = await tx
    .select({ name: aiModels.name })
    .from(knowledgeSettings)
    .innerJoin(aiModels, eq(aiModels.id, knowledgeSettings.embeddingModelId))
    .where(eq(aiModels.providerId, providerId));
  if (used) throw new AppError("KNOWLEDGE_MODEL_IN_USE", { field: "isExternal", detail: used.name });
}

export function createAiProvidersService(db: Database, secrets: SecretBox) {
  const { apiKeySealed, updatedAt: _, ...columns } = getTableColumns(aiProviders);

  const selectViews = () =>
    db
      .select({ ...columns, apiKeySealed, modelCount: count(aiModels.id) })
      .from(aiProviders)
      .leftJoin(aiModels, eq(aiModels.providerId, aiProviders.id))
      .groupBy(aiProviders.id);

  const toView = ({ apiKeySealed: sealed, ...row }: Awaited<ReturnType<typeof selectViews>>[number]) => ({
    ...row,
    hasKey: sealed !== null
  });

  async function get(id: string): Promise<AiProviderView> {
    const [row] = await selectViews().where(eq(aiProviders.id, id));
    if (!row) throw new AppError("AI_PROVIDER_NOT_FOUND");
    return toView(row);
  }

  async function lockProvider(tx: Transaction, id: string) {
    const [provider] = await tx.select().from(aiProviders).where(eq(aiProviders.id, id)).for("update");
    if (!provider) throw new AppError("AI_PROVIDER_NOT_FOUND");
    return { provider, entity: { type: "AiProvider" as const, id, label: provider.name } };
  }

  return {
    /** All of them: there are only a few. */
    async list(): Promise<AiProviderView[]> {
      return (await selectViews().orderBy(asc(aiProviders.name))).map(toView);
    },

    async create(
      actor: Actor,
      { apiKey, isExternal, ...details }: z.output<typeof aiProviderCreateSchema>
    ): Promise<AiProviderView> {
      const id = randomUUID();
      const values = { ...details, isExternal: leavesNetwork(details.kind, isExternal) };
      await db
        .transaction(async (tx) => {
          await tx
            .insert(aiProviders)
            .values({ id, ...values, apiKeySealed: apiKey ? secrets.seal(apiKey, id) : null });
          await recordAudit(tx, actor, {
            action: "AI_PROVIDER_CREATED",
            entity: { type: "AiProvider", id, label: details.name },
            details: { ...values, hasKey: apiKey !== "" }
          });
        })
        .catch(explainTakenName);
      return get(id);
    },

    async update(
      actor: Actor,
      { id, apiKey, isExternal, ...details }: z.output<typeof aiProviderUpdateSchema>
    ): Promise<AiProviderView> {
      await db
        .transaction(async (tx) => {
          const { provider, entity } = await lockProvider(tx, id);
          if (provider.kind === "openai-compatible" && details.baseUrl === null)
            throw new AppError("AI_BASE_URL_REQUIRED", { field: "baseUrl" });
          if (provider.kind === "anthropic" && apiKey === "")
            throw new AppError("AI_KEY_REQUIRED", { field: "apiKey" });
          // Otherwise anybody who may edit providers could send the saved key to a server of their own
          const moved = originOf(details.baseUrl) !== originOf(provider.baseUrl);
          if (moved && provider.apiKeySealed !== null && apiKey === undefined)
            throw new AppError("AI_KEY_REQUIRED", { field: "apiKey", detail: "server manzili o'zgardi" });

          const values = { ...details, isExternal: leavesNetwork(provider.kind, isExternal) };
          if (values.isExternal && !provider.isExternal) {
            await requireNoInternalAgents(tx, id);
            await requireNoKnowledgeModel(tx, id);
          }
          const sealed = apiKey ? secrets.seal(apiKey, id) : null;
          await tx
            .update(aiProviders)
            .set({ ...values, ...(apiKey !== undefined && { apiKeySealed: sealed }) })
            .where(eq(aiProviders.id, id));
          await recordAudit(tx, actor, {
            action: "AI_PROVIDER_UPDATED",
            entity,
            details: { ...values, keyChanged: apiKey !== undefined }
          });
        })
        .catch(explainTakenName);
      return get(id);
    },

    async remove(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { provider, entity } = await lockProvider(tx, id);
        const models = await tx.$count(aiModels, eq(aiModels.providerId, id));
        if (models > 0) throw new AppError("AI_PROVIDER_IN_USE", { detail: `${models} ta model` });
        await tx.delete(aiProviders).where(eq(aiProviders.id, id));
        await recordAudit(tx, actor, {
          action: "AI_PROVIDER_DELETED",
          entity,
          details: { kind: provider.kind, baseUrl: provider.baseUrl }
        });
      });
    },

    /** Asks the provider which models it has: a connection check and the choices of the model form. */
    async availableModels(id: string): Promise<string[]> {
      const [provider] = await db.select().from(aiProviders).where(eq(aiProviders.id, id));
      if (!provider) throw new AppError("AI_PROVIDER_NOT_FOUND");
      return listProviderModels(accessOf(secrets, provider));
    }
  };
}

export type AiProvidersService = ReturnType<typeof createAiProvidersService>;
