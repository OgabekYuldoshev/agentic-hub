import type { KnowledgeDocumentStatus } from "@adliya/contracts";

import type { ApiOutputs } from "@/shared/api";

export type KnowledgeBase = ApiOutputs["knowledge"]["bases"]["get"];
export type KnowledgeDocument = ApiOutputs["knowledge"]["documents"]["list"]["items"][number];

export const KNOWLEDGE_STATUS_LABELS: Record<KnowledgeDocumentStatus, string> = {
  QUEUED: "Navbatda",
  PROCESSING: "Qayta ishlanmoqda",
  READY: "Tayyor",
  FAILED: "Xatolik"
};

/** Documents still on their way into the search. */
export const pendingCount = ({ documents }: Pick<KnowledgeBase, "documents">) =>
  documents.QUEUED + documents.PROCESSING;
