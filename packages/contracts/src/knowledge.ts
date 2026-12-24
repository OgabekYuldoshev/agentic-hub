import { z } from "zod";

import { idSchema, optionalText, pageSchema, sortSchema } from "./common.ts";

/** What can be read, by file extension. Browsers name the types of these files too differently to rely on. */
export const KNOWLEDGE_FILE_EXTENSIONS = [".pdf", ".docx", ".xlsx", ".csv", ".txt", ".md"] as const;
/** The same for people */
export const KNOWLEDGE_FILE_TYPES = "PDF, Word (.docx), Excel (.xlsx), CSV va matn (.txt, .md)";
export type KnowledgeFileExtension = (typeof KNOWLEDGE_FILE_EXTENSIONS)[number];

/** QUEUED and PROCESSING documents are not searched yet; a FAILED one says why in its `error`. */
export const KNOWLEDGE_DOCUMENT_STATUSES = ["QUEUED", "PROCESSING", "READY", "FAILED"] as const;
export type KnowledgeDocumentStatus = (typeof KNOWLEDGE_DOCUMENT_STATUSES)[number];

/** More of them in one agent would only dilute its search. */
export const AGENT_KNOWLEDGE_BASES_MAX = 20;
export const KNOWLEDGE_QUERY_MAX = 1000;

const baseFields = {
  name: z.string().trim().min(1, "Nomini kiriting").max(100, "Ko'pi bilan 100 ta belgi"),
  description: optionalText(500),
  /** Only agents that never leave the ministry's network may use it */
  internalOnly: z.boolean()
};

export const knowledgeBaseCreateSchema = z.object(baseFields);
export const knowledgeBaseUpdateSchema = z.object({ id: idSchema, ...baseFields });

export const knowledgeBaseListSchema = pageSchema.extend({
  search: z.string().trim().max(100).optional(),
  sort: sortSchema(["name", "updatedAt"]).optional()
});

export const knowledgeDocumentListSchema = pageSchema.extend({
  knowledgeBaseId: idSchema,
  search: z.string().trim().max(100).optional(),
  status: z.enum(KNOWLEDGE_DOCUMENT_STATUSES).optional(),
  sort: sortSchema(["name", "createdAt"]).optional()
});

/** A document as its author made it, by pages. */
export const knowledgeContentSchema = pageSchema.extend({
  documentId: idSchema,
  /** Of a spreadsheet, from 0 */
  sheet: z.number().int().min(0).max(1000).default(0)
});

/** The pieces a document is searched by, in order. */
export const knowledgePassageListSchema = pageSchema.extend({
  documentId: idSchema,
  search: z.string().trim().max(KNOWLEDGE_QUERY_MAX).optional()
});

export const knowledgeSearchSchema = z.object({
  knowledgeBaseId: idSchema,
  /** Only in this document of the base */
  documentId: idSchema.optional(),
  query: z
    .string()
    .trim()
    .min(1, "Savolni kiriting")
    .max(KNOWLEDGE_QUERY_MAX, `Ko'pi bilan ${KNOWLEDGE_QUERY_MAX} ta belgi`)
});

/** A piece of a document found for a question. */
export interface KnowledgePassage {
  id: string;
  documentId: string;
  documentName: string;
  knowledgeBaseName: string;
  /** Null: the file has no pages (Word, text) */
  page: number | null;
  /** The article or section it stands in */
  heading: string | null;
  text: string;
  /** 0…1: how close it is in meaning. Comparable only within one search */
  score: number;
}
