import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import type { KnowledgeFileExtension } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { and, asc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import type { Logger } from "pino";

import { AppError } from "../../core/errors.ts";
import type { FileStorage } from "../../core/storage.ts";
import { describeFailure } from "../ai/provider-client.ts";
import { type CurrentModel, type KnowledgeModel, REQUEUED } from "./knowledge-model.ts";
import { UnreadableDocumentError } from "./parsing/blocks.ts";
import { parseDocument } from "./parsing/parse-document.ts";

const { knowledgeChunks, knowledgeCleanups, knowledgeDocuments } = schema;

const POLL_MS = 5000;
/** A worker silent for so long is taken for dead */
const LEASE_SECONDS = 120;
const RENEW_MS = 30_000;
/** With the growing pauses between them this is about half an hour */
const MAX_ATTEMPTS = 10;
const MAX_PAUSE_SECONDS = 300;
const EMBED_BATCH = 64;
const INSERT_BATCH = 1000;

const inSeconds = (seconds: number) => sql`now() + make_interval(secs => ${seconds})`;

type Document = typeof knowledgeDocuments.$inferSelect;

interface Dependencies {
  db: Database;
  storage: FileStorage;
  knowledgeModel: KnowledgeModel;
  logger: Logger;
}

/**
 * Makes uploaded documents searchable, one at a time. The queue is the documents table itself, so nothing is lost with
 * the process, and several instances may work on it at once.
 */
export function createIndexer({ db, storage, knowledgeModel, logger }: Dependencies) {
  const stopping = new AbortController();
  let running: Promise<void> | null = null;
  let checked = false;
  let wakeUp: () => void = () => undefined;

  /** Documents of an older format, or of a Qdrant that lost its data, go through the queue again. */
  async function requeueOutdated({ index }: CurrentModel): Promise<void> {
    const present = await index.exists();
    await db
      .update(knowledgeDocuments)
      .set(REQUEUED)
      .where(
        and(eq(knowledgeDocuments.status, "READY"), present ? ne(knowledgeDocuments.indexedIn, index.name) : undefined)
      );
  }

  async function claim(): Promise<Document | null> {
    const next = db
      .select({ id: knowledgeDocuments.id })
      .from(knowledgeDocuments)
      .where(
        and(inArray(knowledgeDocuments.status, ["QUEUED", "PROCESSING"]), lte(knowledgeDocuments.runAt, sql`now()`))
      )
      .orderBy(asc(knowledgeDocuments.runAt))
      .limit(1)
      .for("update", { skipLocked: true });
    const [document] = await db
      .update(knowledgeDocuments)
      .set({
        status: "PROCESSING",
        runId: randomUUID(),
        attempts: sql`${knowledgeDocuments.attempts} + 1`,
        runAt: inSeconds(LEASE_SECONDS)
      })
      .where(eq(knowledgeDocuments.id, sql`(${next})`))
      .returning();
    return document ?? null;
  }

  /** Matches only while the document is still ours: not deleted, not taken over by another worker. */
  const ours = ({ id, runId }: Document) =>
    and(eq(knowledgeDocuments.id, id), eq(knowledgeDocuments.runId, runId ?? ""));

  async function read({ storageKey, name }: Document, signal: AbortSignal) {
    const body = await storage.get(storageKey);
    if (!body) throw new UnreadableDocumentError("Fayl omborda topilmadi, uni qayta yuklang");
    const data = new Uint8Array(await new Response(body).arrayBuffer());
    return parseDocument({ data, extension: extname(name).toLowerCase() as KnowledgeFileExtension }, signal);
  }

  async function process(document: Document, { embed, index }: CurrentModel, signal: AbortSignal): Promise<void> {
    const { chunks, pageCount, unreadPages } = await read(document, signal);
    const rows = chunks.map((chunk, position) => ({ id: randomUUID(), documentId: document.id, position, ...chunk }));

    // Written down first, so that whatever happens next the vectors can be found and removed
    await db.update(knowledgeDocuments).set({ indexedIn: index.name }).where(ours(document));
    // What an earlier run left would take places in the search
    await index.removeDocument(document.id);
    let finished = false;
    try {
      for (let start = 0; start < rows.length; start += EMBED_BATCH) {
        signal.throwIfAborted();
        const batch = rows.slice(start, start + EMBED_BATCH);
        // The heading says what a piece from the middle of an article is about
        const vectors = await embed(
          batch.map(({ heading, text }) => (heading ? `${heading}\n${text}` : text)),
          signal
        );
        const { knowledgeBaseId, id: documentId } = document;
        await index.add(batch.map(({ id }, at) => ({ id, vector: vectors[at] ?? [], knowledgeBaseId, documentId })));
      }
      finished = await db.transaction(async (tx) => {
        const updated = await tx
          .update(knowledgeDocuments)
          .set({
            status: "READY",
            error: null,
            runId: null,
            pageCount,
            unreadPages,
            chunkCount: rows.length
          })
          .where(ours(document))
          .returning({ id: knowledgeDocuments.id });
        if (updated.length === 0) return false;
        await tx.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, document.id));
        for (let start = 0; start < rows.length; start += INSERT_BATCH)
          await tx.insert(knowledgeChunks).values(rows.slice(start, start + INSERT_BATCH));
        return true;
      });
    } finally {
      if (!finished)
        await index
          .removePoints(rows.map(({ id }) => id))
          .catch((err: unknown) => logger.warn({ err, documentId: document.id }, "Vectors of a failed run are left"));
    }
  }

  async function fail(document: Document, error: unknown): Promise<void> {
    if (error instanceof UnreadableDocumentError) {
      await db
        .update(knowledgeDocuments)
        .set({ status: "FAILED", error: error.message, runId: null })
        .where(ours(document));
      return;
    }
    logger.warn({ err: error, documentId: document.id, attempt: document.attempts }, "Document was not indexed");
    const last = document.attempts >= MAX_ATTEMPTS;
    await db
      .update(knowledgeDocuments)
      .set({
        status: last ? "FAILED" : "QUEUED",
        error: `Qayta ishlab bo'lmadi: ${describeFailure(error)}`,
        runId: null,
        runAt: inSeconds(Math.min(5 * 2 ** (document.attempts - 1), MAX_PAUSE_SECONDS))
      })
      .where(ours(document));
  }

  async function work(document: Document, model: CurrentModel): Promise<void> {
    // A file that brings the whole process down never gets to `fail`
    if (document.attempts > MAX_ATTEMPTS)
      return fail(document, new UnreadableDocumentError("Bir necha marta urinildi, lekin qayta ishlab bo'lmadi"));

    const lost = new AbortController();
    const renewal = setInterval(() => {
      db.update(knowledgeDocuments)
        .set({ runAt: inSeconds(LEASE_SECONDS) })
        .where(ours(document))
        .returning({ id: knowledgeDocuments.id })
        .then(
          (kept) => kept.length === 0 && lost.abort(),
          (err: unknown) => logger.warn({ err }, "The lease of a document was not renewed")
        );
    }, RENEW_MS);
    try {
      await process(document, model, AbortSignal.any([stopping.signal, lost.signal]));
    } catch (error) {
      if (stopping.signal.aborted)
        // Not its fault: the next start goes on with it at once
        await db
          .update(knowledgeDocuments)
          .set({ status: "QUEUED", runId: null, attempts: document.attempts - 1, runAt: sql`now()` })
          .where(ours(document));
      else if (!lost.signal.aborted) await fail(document, error);
    } finally {
      clearInterval(renewal);
    }
  }

  /** Removes what one deleted document left behind. */
  async function cleanUp(): Promise<boolean> {
    const next = db
      .select({ id: knowledgeCleanups.documentId })
      .from(knowledgeCleanups)
      .where(lte(knowledgeCleanups.runAt, sql`now()`))
      .orderBy(asc(knowledgeCleanups.runAt))
      .limit(1)
      .for("update", { skipLocked: true });
    // Postponed first: a failure below is then simply tried again
    const [left] = await db
      .update(knowledgeCleanups)
      .set({ runAt: inSeconds(MAX_PAUSE_SECONDS) })
      .where(eq(knowledgeCleanups.documentId, sql`(${next})`))
      .returning();
    if (!left) return false;
    try {
      if (left.indexedIn) await knowledgeModel.indexOf(left.indexedIn).removeDocument(left.documentId);
      await storage.remove(left.storageKey);
      await db.delete(knowledgeCleanups).where(eq(knowledgeCleanups.documentId, left.documentId));
    } catch (err) {
      logger.warn({ err, documentId: left.documentId }, "What a deleted document left was not removed");
    }
    return true;
  }

  /** Null while there is none to work with: documents then wait in the queue without losing attempts. */
  async function usableModel(): Promise<CurrentModel | null> {
    try {
      return await knowledgeModel.current();
    } catch (error) {
      if (error instanceof AppError) return null;
      throw error;
    }
  }

  /** Everything that is due now. */
  async function drain(): Promise<void> {
    while (!stopping.signal.aborted) {
      const cleaned = await cleanUp();
      const model = await usableModel();
      if (model && !checked) {
        await requeueOutdated(model);
        checked = true;
      }
      const document = model && (await claim());
      if (document) await work(document, model);
      else if (!cleaned) return;
    }
  }

  async function run(): Promise<void> {
    while (!stopping.signal.aborted) {
      const woken = new Promise<void>((resolve) => {
        wakeUp = resolve;
      });
      try {
        await drain();
      } catch (err) {
        logger.error({ err }, "The document queue stumbled");
      }
      if (stopping.signal.aborted) return;
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([
        woken,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, POLL_MS);
        })
      ]);
      clearTimeout(timer);
    }
  }

  return {
    start(): void {
      running ??= run();
    },
    /** There is something new: do not wait for the next look at the queue. */
    wake: () => wakeUp(),
    /** Resolves when the current document is put back into the queue. */
    async stop(): Promise<void> {
      stopping.abort();
      wakeUp();
      await running;
    }
  };
}

export type Indexer = ReturnType<typeof createIndexer>;
