import { createHash, randomUUID } from "node:crypto";
import { extname } from "node:path";
import {
  KNOWLEDGE_FILE_EXTENSIONS,
  type KnowledgeDocumentStatus,
  type KnowledgeFileExtension,
  type KnowledgePassage,
  type knowledgeBaseCreateSchema,
  type knowledgeBaseListSchema,
  type knowledgeBaseUpdateSchema,
  type knowledgeContentSchema,
  type knowledgeDocumentListSchema,
  type knowledgePassageListSchema,
  type knowledgeSearchSchema,
  MAX_FILE_SIZE,
  type Page
} from "@agentic-hub/contracts";
import { type Database, schema, type Transaction } from "@agentic-hub/db";
import { and, asc, count, eq, ilike, inArray, or } from "drizzle-orm";
import type { z } from "zod";

import type { Actor } from "../../core/actor.ts";
import { recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import { containsPattern, orderBy } from "../../core/list.ts";
import type { FileStorage } from "../../core/storage.ts";
import type { Download } from "../files/download.route.ts";
import { createContentReader } from "./document-content.ts";
import type { Indexer } from "./indexer.ts";
import { REQUEUED } from "./knowledge-model.ts";
import { type Block, UnreadableDocumentError } from "./parsing/blocks.ts";
import type { TableView } from "./parsing/table.ts";
import type { Search } from "./search.ts";
import { matcherOf } from "./search-text.ts";

const { agentKnowledgeBases, agents, knowledgeBases, knowledgeChunks, knowledgeCleanups, knowledgeDocuments } = schema;

const MIME_TYPES: Record<KnowledgeFileExtension, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".md": "text/markdown"
};

export interface KnowledgeBaseView {
  id: string;
  name: string;
  description: string | null;
  internalOnly: boolean;
  updatedAt: Date;
  documents: Record<KnowledgeDocumentStatus, number>;
  /** Who answers from it */
  agents: { id: string; name: string }[];
}

export interface KnowledgeDocumentView {
  id: string;
  name: string;
  size: number;
  status: KnowledgeDocumentStatus;
  error: string | null;
  pageCount: number | null;
  /** Pages without any text: they are not searched */
  unreadPages: number;
  authorLabel: string;
  createdAt: Date;
  /** Of the original file */
  url: string;
}

export type KnowledgeDocumentDetails = KnowledgeDocumentView & { knowledgeBase: { id: string; name: string } };

/** A piece of a document's text, as it is searched. */
export type KnowledgeTextView = Pick<typeof knowledgeChunks.$inferSelect, "id" | "page" | "heading" | "text">;

export type KnowledgeContentView =
  /** Browsers show it themselves, from its address */
  | { kind: "pdf" }
  | ({ kind: "text" } & Page<Pick<Block, "text" | "isHeading">>)
  | ({ kind: "table"; sheets: string[]; columns: string[] } & Page<TableView["rows"][number]>);

function pageOf<T>(all: T[], { page, size }: { page: number; size: number }): Page<T> {
  return { items: all.slice((page - 1) * size, page * size), total: all.length, page, size };
}

interface Dependencies {
  db: Database;
  storage: FileStorage;
  search: Search;
  indexer: Pick<Indexer, "wake">;
}

const documentColumns = {
  id: knowledgeDocuments.id,
  name: knowledgeDocuments.name,
  size: knowledgeDocuments.size,
  status: knowledgeDocuments.status,
  error: knowledgeDocuments.error,
  pageCount: knowledgeDocuments.pageCount,
  unreadPages: knowledgeDocuments.unreadPages,
  authorLabel: knowledgeDocuments.authorLabel,
  createdAt: knowledgeDocuments.createdAt
};

const documentView = (row: Omit<KnowledgeDocumentView, "url">): KnowledgeDocumentView => ({
  ...row,
  url: `/api/knowledge-documents/${row.id}`
});

function extensionOf(name: string): KnowledgeFileExtension {
  const extension = extname(name).toLowerCase();
  const known = KNOWLEDGE_FILE_EXTENSIONS.find((candidate) => candidate === extension);
  if (!known) throw new AppError("KNOWLEDGE_FILE_UNSUPPORTED");
  return known;
}

/** Long names keep their extension: it tells how to read the file. */
function shortName(name: string, extension: string): string {
  return name.length <= 255 ? name : name.slice(0, 255 - extension.length) + extension;
}

function explainViolation(error: unknown): never {
  const constraint = violatedConstraint(error);
  if (constraint === "knowledge_bases_name_key") throw new AppError("KNOWLEDGE_BASE_NAME_TAKEN", { field: "name" });
  if (constraint === "knowledge_documents_content_key") throw new AppError("KNOWLEDGE_DOCUMENT_EXISTS");
  if (constraint === "knowledge_documents_knowledge_base_id_knowledge_bases_id_fk")
    throw new AppError("KNOWLEDGE_BASE_NOT_FOUND");
  throw error;
}

const namesOf = (rows: { name: string }[]) => {
  const shown = rows.slice(0, 3).map(({ name }) => name);
  return rows.length > shown.length ? `${shown.join(", ")} va yana ${rows.length - shown.length} ta` : shown.join(", ");
};

export function createKnowledgeService({ db, storage, search, indexer }: Dependencies) {
  const readStored = createContentReader(storage);

  type BaseRow = typeof knowledgeBases.$inferSelect;

  async function describe(rows: BaseRow[]): Promise<KnowledgeBaseView[]> {
    const ids = rows.map(({ id }) => id);
    const [counts, users] = await Promise.all([
      db
        .select({ baseId: knowledgeDocuments.knowledgeBaseId, status: knowledgeDocuments.status, count: count() })
        .from(knowledgeDocuments)
        .where(inArray(knowledgeDocuments.knowledgeBaseId, ids))
        .groupBy(knowledgeDocuments.knowledgeBaseId, knowledgeDocuments.status),
      db
        .select({ baseId: agentKnowledgeBases.knowledgeBaseId, id: agents.id, name: agents.name })
        .from(agentKnowledgeBases)
        .innerJoin(agents, eq(agents.id, agentKnowledgeBases.agentId))
        .where(inArray(agentKnowledgeBases.knowledgeBaseId, ids))
        .orderBy(asc(agents.name))
    ]);
    return rows.map(({ id, name, description, internalOnly, updatedAt }) => {
      const documents = { QUEUED: 0, PROCESSING: 0, READY: 0, FAILED: 0 };
      for (const row of counts) if (row.baseId === id) documents[row.status] = row.count;
      return {
        id,
        name,
        description,
        internalOnly,
        updatedAt,
        documents,
        agents: users.filter(({ baseId }) => baseId === id).map((agent) => ({ id: agent.id, name: agent.name }))
      };
    });
  }

  async function getBase(id: string): Promise<KnowledgeBaseView> {
    const [view] = await describe(await db.select().from(knowledgeBases).where(eq(knowledgeBases.id, id)));
    if (!view) throw new AppError("KNOWLEDGE_BASE_NOT_FOUND");
    return view;
  }

  async function lockBase(tx: Transaction, id: string) {
    const [base] = await tx.select().from(knowledgeBases).where(eq(knowledgeBases.id, id)).for("update");
    if (!base) throw new AppError("KNOWLEDGE_BASE_NOT_FOUND");
    const users = await tx
      .select({ name: agents.name, internalOnly: agents.internalOnly })
      .from(agentKnowledgeBases)
      .innerJoin(agents, eq(agents.id, agentKnowledgeBases.agentId))
      .where(eq(agentKnowledgeBases.knowledgeBaseId, id))
      .orderBy(asc(agents.name));
    return { base, users, entity: { type: "KnowledgeBase" as const, id, label: base.name } };
  }

  return {
    getBase,

    async listBases(input: z.output<typeof knowledgeBaseListSchema>): Promise<Page<KnowledgeBaseView>> {
      const pattern = input.search ? containsPattern(input.search) : null;
      const where = pattern
        ? or(ilike(knowledgeBases.name, pattern), ilike(knowledgeBases.description, pattern))
        : undefined;
      const [rows, total] = await Promise.all([
        db
          .select()
          .from(knowledgeBases)
          .where(where)
          .orderBy(...orderBy(input.sort ?? "name,asc", knowledgeBases, knowledgeBases.id))
          .limit(input.size)
          .offset((input.page - 1) * input.size),
        db.$count(knowledgeBases, where)
      ]);
      return { items: await describe(rows), total, page: input.page, size: input.size };
    },

    baseOptions: () =>
      db
        .select({
          id: knowledgeBases.id,
          name: knowledgeBases.name,
          description: knowledgeBases.description,
          internalOnly: knowledgeBases.internalOnly,
          /** Documents an agent can be answered from now */
          readyCount: count(knowledgeDocuments.id)
        })
        .from(knowledgeBases)
        .leftJoin(
          knowledgeDocuments,
          and(eq(knowledgeDocuments.knowledgeBaseId, knowledgeBases.id), eq(knowledgeDocuments.status, "READY"))
        )
        .groupBy(knowledgeBases.id)
        .orderBy(asc(knowledgeBases.name)),

    async createBase(actor: Actor, values: z.output<typeof knowledgeBaseCreateSchema>): Promise<KnowledgeBaseView> {
      const id = await db
        .transaction(async (tx) => {
          const [base] = await tx.insert(knowledgeBases).values(values).returning({ id: knowledgeBases.id });
          if (!base) throw new Error("The knowledge base was not created");
          await recordAudit(tx, actor, {
            action: "KNOWLEDGE_BASE_CREATED",
            entity: { type: "KnowledgeBase", id: base.id, label: values.name },
            details: values
          });
          return base.id;
        })
        .catch(explainViolation);
      return getBase(id);
    },

    async updateBase(
      actor: Actor,
      { id, ...values }: z.output<typeof knowledgeBaseUpdateSchema>
    ): Promise<KnowledgeBaseView> {
      await db
        .transaction(async (tx) => {
          const { users, entity } = await lockBase(tx, id);
          // Agents check the other direction (`agents.service.ts`)
          const outside = users.filter((agent) => !agent.internalOnly);
          if (values.internalOnly && outside.length > 0)
            throw new AppError("KNOWLEDGE_USED_OUTSIDE", { field: "internalOnly", detail: namesOf(outside) });
          await tx.update(knowledgeBases).set(values).where(eq(knowledgeBases.id, id));
          await recordAudit(tx, actor, { action: "KNOWLEDGE_BASE_UPDATED", entity, details: values });
        })
        .catch(explainViolation);
      return getBase(id);
    },

    /** Its documents go with it. */
    async removeBase(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { users, entity } = await lockBase(tx, id);
        if (users.length > 0) throw new AppError("KNOWLEDGE_BASE_IN_USE", { detail: namesOf(users) });
        const documents = await tx
          .delete(knowledgeDocuments)
          .where(eq(knowledgeDocuments.knowledgeBaseId, id))
          .returning({
            documentId: knowledgeDocuments.id,
            storageKey: knowledgeDocuments.storageKey,
            indexedIn: knowledgeDocuments.indexedIn,
            name: knowledgeDocuments.name
          });
        if (documents.length > 0)
          await tx.insert(knowledgeCleanups).values(documents.map(({ name: _, ...left }) => left));
        await tx.delete(knowledgeBases).where(eq(knowledgeBases.id, id));
        await recordAudit(tx, actor, {
          action: "KNOWLEDGE_BASE_DELETED",
          entity,
          details: { documents: documents.map(({ name }) => name) }
        });
      });
      indexer.wake();
    },

    async listDocuments(input: z.output<typeof knowledgeDocumentListSchema>): Promise<Page<KnowledgeDocumentView>> {
      const where = and(
        eq(knowledgeDocuments.knowledgeBaseId, input.knowledgeBaseId),
        input.search ? ilike(knowledgeDocuments.name, containsPattern(input.search)) : undefined,
        input.status && eq(knowledgeDocuments.status, input.status)
      );
      const [rows, total] = await Promise.all([
        db
          .select(documentColumns)
          .from(knowledgeDocuments)
          .where(where)
          .orderBy(...orderBy(input.sort ?? "createdAt,desc", knowledgeDocuments, knowledgeDocuments.id))
          .limit(input.size)
          .offset((input.page - 1) * input.size),
        db.$count(knowledgeDocuments, where)
      ]);
      return { items: rows.map(documentView), total, page: input.page, size: input.size };
    },

    async getDocument(id: string): Promise<KnowledgeDocumentDetails> {
      const [row] = await db
        .select({ document: documentColumns, knowledgeBase: { id: knowledgeBases.id, name: knowledgeBases.name } })
        .from(knowledgeDocuments)
        .innerJoin(knowledgeBases, eq(knowledgeBases.id, knowledgeDocuments.knowledgeBaseId))
        .where(eq(knowledgeDocuments.id, id));
      if (!row) throw new AppError("NOT_FOUND");
      return { ...documentView(row.document), knowledgeBase: row.knowledgeBase };
    },

    async getContent(input: z.output<typeof knowledgeContentSchema>): Promise<KnowledgeContentView> {
      const [document] = await db.select().from(knowledgeDocuments).where(eq(knowledgeDocuments.id, input.documentId));
      if (!document) throw new AppError("NOT_FOUND");
      const extension = extensionOf(document.name);
      if (extension === ".pdf") return { kind: "pdf" };
      const content = await readStored({ id: document.id, storageKey: document.storageKey, extension }).catch(
        (error: unknown) => {
          if (error instanceof UnreadableDocumentError) throw new AppError("FILE_INVALID", { detail: error.message });
          throw error;
        }
      );
      if (!content) throw new AppError("NOT_FOUND");
      const matches = input.search ? matcherOf(input.search) : () => true;
      if (content.kind === "text") {
        const { items, ...page } = pageOf(
          content.blocks.filter(({ text }) => matches(text)),
          input
        );
        return { kind: "text", ...page, items: items.map(({ text, isHeading }) => ({ text, isHeading })) };
      }
      const table = content.tables[input.sheet];
      return {
        kind: "table",
        sheets: content.tables.map(({ name }, index) => name ?? `${index + 1}-varaq`),
        columns: table?.columns ?? [],
        ...pageOf(
          (table?.rows ?? []).filter(({ cells }) => cells.some(matches)),
          input
        )
      };
    },

    async listPassages(input: z.output<typeof knowledgePassageListSchema>): Promise<Page<KnowledgeTextView>> {
      const where = eq(knowledgeChunks.documentId, input.documentId);
      const [items, total] = await Promise.all([
        db
          .select({
            id: knowledgeChunks.id,
            page: knowledgeChunks.page,
            heading: knowledgeChunks.heading,
            text: knowledgeChunks.text
          })
          .from(knowledgeChunks)
          .where(where)
          .orderBy(asc(knowledgeChunks.position))
          .limit(input.size)
          .offset((input.page - 1) * input.size),
        db.$count(knowledgeChunks, where)
      ]);
      return { items, total, page: input.page, size: input.size };
    },

    async addDocument(
      actor: Actor,
      { knowledgeBaseId, file }: { knowledgeBaseId: string; file: File }
    ): Promise<KnowledgeDocumentView> {
      const extension = extensionOf(file.name);
      if (file.size === 0) throw new AppError("FILE_INVALID");
      if (file.size > MAX_FILE_SIZE) throw new AppError("FILE_TOO_LARGE");
      const data = new Uint8Array(await file.arrayBuffer());
      const contentHash = createHash("sha256").update(data).digest("hex");
      // The constraint decides; this only saves storing the file for nothing
      const [same] = await db
        .select({ name: knowledgeDocuments.name })
        .from(knowledgeDocuments)
        .where(
          and(eq(knowledgeDocuments.knowledgeBaseId, knowledgeBaseId), eq(knowledgeDocuments.contentHash, contentHash))
        );
      if (same) throw new AppError("KNOWLEDGE_DOCUMENT_EXISTS", { detail: same.name });

      const id = randomUUID();
      const name = shortName(file.name.normalize("NFC"), extension);
      const storageKey = `knowledge/${new Date().toISOString().slice(0, 7)}/${id}`;
      await storage.put(storageKey, data, MIME_TYPES[extension]);
      try {
        const document = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(knowledgeDocuments)
            .values({ id, knowledgeBaseId, name, storageKey, size: file.size, contentHash, authorLabel: actor.email })
            .returning(documentColumns);
          if (!row) throw new Error("The document was not recorded");
          await recordAudit(tx, actor, {
            action: "KNOWLEDGE_DOCUMENT_ADDED",
            entity: { type: "KnowledgeDocument", id, label: name },
            details: { knowledgeBaseId, size: file.size, contentHash }
          });
          return row;
        });
        indexer.wake();
        return documentView(document);
      } catch (error) {
        await storage.remove(storageKey);
        return explainViolation(error);
      }
    },

    async retryDocument(id: string): Promise<void> {
      const queued = await db
        .update(knowledgeDocuments)
        .set(REQUEUED)
        .where(and(eq(knowledgeDocuments.id, id), eq(knowledgeDocuments.status, "FAILED")))
        .returning({ id: knowledgeDocuments.id });
      if (queued.length === 0) throw new AppError("NOT_FOUND");
      indexer.wake();
    },

    async removeDocument(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const [document] = await tx.delete(knowledgeDocuments).where(eq(knowledgeDocuments.id, id)).returning();
        if (!document) throw new AppError("NOT_FOUND");
        await tx
          .insert(knowledgeCleanups)
          .values({ documentId: id, storageKey: document.storageKey, indexedIn: document.indexedIn });
        await recordAudit(tx, actor, {
          action: "KNOWLEDGE_DOCUMENT_DELETED",
          entity: { type: "KnowledgeDocument", id, label: document.name },
          details: { knowledgeBaseId: document.knowledgeBaseId }
        });
      });
      indexer.wake();
    },

    async openDocument(actor: Actor, id: string): Promise<Download> {
      if (!actor.permissions.has("KNOWLEDGE_READ")) throw new AppError("NOT_FOUND");
      const [document] = await db.select().from(knowledgeDocuments).where(eq(knowledgeDocuments.id, id));
      const body = document && (await storage.get(document.storageKey));
      if (!body) throw new AppError("NOT_FOUND");
      const { name, size } = document;
      return { file: { name, size, mimeType: MIME_TYPES[extensionOf(name)] }, body };
    },

    /** What an agent would be given for this question. */
    async search(
      { knowledgeBaseId, documentId, query }: z.output<typeof knowledgeSearchSchema>,
      signal: AbortSignal | undefined
    ): Promise<KnowledgePassage[]> {
      await getBase(knowledgeBaseId);
      return search([knowledgeBaseId], { prompt: query, documentId }, signal);
    }
  };
}

export type KnowledgeService = ReturnType<typeof createKnowledgeService>;
