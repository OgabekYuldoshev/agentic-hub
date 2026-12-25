import type { AgentStatus } from "@agentic-hub/contracts";
import { Badge } from "@mantine/core";

import { AGENT_STATUS_LABELS } from "../model/types.ts";

const COLORS: Record<AgentStatus, string> = { DRAFT: "yellow", ACTIVE: "teal", DISABLED: "gray" };

export function AgentStatusBadge({ status }: { status: AgentStatus }) {
  return (
    <Badge variant="dot" color={COLORS[status]}>
      {AGENT_STATUS_LABELS[status]}
    </Badge>
  );
}
