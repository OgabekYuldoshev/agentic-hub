import type { AgentRequestStatus } from "@agentic-hub/contracts";
import { Badge } from "@mantine/core";

import { REQUEST_STATUS_LABELS } from "../model/types.ts";

const COLORS: Record<AgentRequestStatus, string> = { RUNNING: "blue", DONE: "green", FAILED: "red", CANCELLED: "gray" };

export function RequestStatusBadge({ status }: { status: AgentRequestStatus }) {
  return (
    <Badge variant="light" color={COLORS[status]}>
      {REQUEST_STATUS_LABELS[status]}
    </Badge>
  );
}
