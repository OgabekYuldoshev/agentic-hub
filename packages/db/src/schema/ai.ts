import { sql } from "drizzle-orm";
import { boolean, index, integer, pgEnum, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { createdAt, id, updatedAt } from "./columns.ts";

export const aiProviderKind = pgEnum("ai_provider_kind", ["openai-compatible", "anthropic"]);

export const aiModelPurpose = pgEnum("ai_model_purpose", ["CHAT", "EMBEDDING"]);

/** Where models run: a server of our own or a cloud API. */
export const aiProviders = pgTable(
  "ai_providers",
  {
    id: id(),
    name: text().notNull(),
    kind: aiProviderKind().notNull(),
    /** Null: the provider's own address */
    baseUrl: text(),
    /** Sealed by the API (see secret-box.ts), never sent to a client */
    apiKeySealed: text(),
    /** Data sent there leaves the ministry's network */
    isExternal: boolean().notNull(),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [uniqueIndex("ai_providers_name_key").on(sql`lower(${t.name})`)]
);

/** Model profiles. Agents point here, so an administrator can change what runs behind them. */
export const aiModels = pgTable(
  "ai_models",
  {
    id: id(),
    providerId: uuid()
      .notNull()
      .references(() => aiProviders.id, { onDelete: "restrict" }),
    name: text().notNull(),
    purpose: aiModelPurpose().notNull().default("CHAT"),
    modelId: text().notNull(),
    contextWindow: integer(),
    supportsTools: boolean().notNull(),
    supportsVision: boolean().notNull(),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [
    uniqueIndex("ai_models_name_key").on(sql`lower(${t.name})`),
    index("ai_models_provider_id_idx").on(t.providerId)
  ]
);
