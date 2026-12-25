import type { KnowledgeDocumentStatus } from "@agentic-hub/contracts";

import type { ApiOutputs } from "@/shared/api";

export type KnowledgeBase = ApiOutputs["knowledge"]["bases"]["get"];
export type KnowledgeDocument = ApiOutputs["knowledge"]["documents"]["list"]["items"][number];
export type KnowledgeDocumentDetails = ApiOutputs["knowledge"]["documents"]["get"];
export type KnowledgeContent = ApiOutputs["knowledge"]["documents"]["content"];
/** A piece of the text of a document */
export type KnowledgeText = ApiOutputs["knowledge"]["documents"]["passages"]["items"][number];

export const KNOWLEDGE_STATUS_LABELS: Record<KnowledgeDocumentStatus, string> = {
  QUEUED: "Navbatda",
  PROCESSING: "Qayta ishlanmoqda",
  READY: "Tayyor",
  FAILED: "Xatolik"
};

/** Documents still on their way into the search. */
export const pendingCount = ({ documents }: Pick<KnowledgeBase, "documents">) =>
  documents.QUEUED + documents.PROCESSING;

/** How often to look whether a document has become ready. */
export const DOCUMENT_POLL_MS = 2000;

export const isPendingDocument = ({ status }: Pick<KnowledgeDocument, "status">) =>
  status === "QUEUED" || status === "PROCESSING";

const sizeOf = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** "2.2 MB · 14 bet" */
export const documentFacts = ({ size, pageCount }: Pick<KnowledgeDocument, "size" | "pageCount">) =>
  [sizeOf(size), pageCount !== null && `${pageCount} bet`].filter(Boolean).join(" · ");
