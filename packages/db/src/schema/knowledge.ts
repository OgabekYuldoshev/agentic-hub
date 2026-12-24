import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { aiModels } from "./ai.ts";
import { createdAt, id, updatedAt } from "./columns.ts";

export const knowledgeDocumentStatus = pgEnum("knowledge_document_status", ["QUEUED", "PROCESSING", "READY", "FAILED"]);

/** One row at most. The model is common to all bases: vectors of different models cannot be searched together. */
export const knowledgeSettings = pgTable(
  "knowledge_settings",
  {
    id: integer().primaryKey().default(1),
    embeddingModelId: uuid()
      .notNull()
      .references(() => aiModels.id, { onDelete: "restrict" }),
    updatedAt: updatedAt()
  },
  (t) => [check("knowledge_settings_single_row", sql`${t.id} = 1`)]
);

/** Documents on one subject. Several agents may use the same one. */
export const knowledgeBases = pgTable(
  "knowledge_bases",
  {
    id: id(),
    name: text().notNull(),
    description: text(),
    /** Its text may only reach models inside the network */
    internalOnly: boolean().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [uniqueIndex("knowledge_bases_name_key").on(sql`lower(${t.name})`)]
);

/** The file itself lies in SeaweedFS under `storageKey`. The row is also its place in the queue of the indexer. */
export const knowledgeDocuments = pgTable(
  "knowledge_documents",
  {
    id: id(),
    knowledgeBaseId: uuid()
      .notNull()
      .references(() => knowledgeBases.id, { onDelete: "cascade" }),
    name: text().notNull(),
    storageKey: text().notNull().unique(),
    size: bigint({ mode: "number" }).notNull(),
    /** SHA-256 of the file: the same one is not taken twice */
    contentHash: text().notNull(),
    status: knowledgeDocumentStatus().notNull().default("QUEUED"),
    /** Why it failed, or why it is being tried again; for people */
    error: text(),
    attempts: integer().notNull().default(0),
    /** QUEUED: when it is due. PROCESSING: when its worker is taken for dead unless it reports before that */
    runAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    /** Names the current run, so that a worker taken for dead cannot finish over its successor */
    runId: uuid(),
    pageCount: integer(),
    /** Pages without any text: most likely scanned pictures */
    unreadPages: integer().notNull().default(0),
    chunkCount: integer().notNull().default(0),
    /** The vector collection that holds it */
    indexedIn: text(),
    /** As in the audit log, it outlives the user */
    authorLabel: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [
    uniqueIndex("knowledge_documents_content_key").on(t.knowledgeBaseId, t.contentHash),
    index("knowledge_documents_queue_idx").on(t.runAt).where(sql`${t.status} in ('QUEUED', 'PROCESSING')`)
  ]
);

/** The pieces that are searched. Qdrant holds only their vectors: what is not here is never found. */
export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: id(),
    documentId: uuid()
      .notNull()
      .references(() => knowledgeDocuments.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    page: integer(),
    heading: text(),
    text: text().notNull()
  },
  (t) => [uniqueIndex("knowledge_chunks_position_key").on(t.documentId, t.position)]
);

/** What a deleted document left in SeaweedFS and Qdrant, written with the deletion itself and worked off later. */
export const knowledgeCleanups = pgTable(
  "knowledge_cleanups",
  {
    documentId: uuid().primaryKey(),
    storageKey: text().notNull(),
    /** The vector collection it was in */
    indexedIn: text(),
    runAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("knowledge_cleanups_run_at_idx").on(t.runAt)]
);

/** Where an agent looks for its answers. */
export const agentKnowledgeBases = pgTable(
  "agent_knowledge_bases",
  {
    agentId: uuid()
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    // Restrict: agents would lose their knowledge unnoticed
    knowledgeBaseId: uuid()
      .notNull()
      .references(() => knowledgeBases.id, { onDelete: "restrict" })
  },
  (t) => [
    primaryKey({ columns: [t.agentId, t.knowledgeBaseId] }),
    index("agent_knowledge_bases_knowledge_base_id_idx").on(t.knowledgeBaseId)
  ]
);
