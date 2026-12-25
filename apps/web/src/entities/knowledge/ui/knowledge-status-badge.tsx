import type { KnowledgeDocumentStatus } from "@agentic-hub/contracts";
import { Badge, Loader } from "@mantine/core";

import { KNOWLEDGE_STATUS_LABELS } from "../model/types.ts";

const COLORS: Record<KnowledgeDocumentStatus, string> = {
  QUEUED: "gray",
  PROCESSING: "blue",
  READY: "teal",
  FAILED: "red"
};

export function KnowledgeStatusBadge({ status }: { status: KnowledgeDocumentStatus }) {
  const working = status === "PROCESSING";
  return (
    <Badge
      variant={working ? "light" : "dot"}
      color={COLORS[status]}
      leftSection={working ? <Loader size={10} color={COLORS[status]} /> : undefined}
    >
      {KNOWLEDGE_STATUS_LABELS[status]}
    </Badge>
  );
}
