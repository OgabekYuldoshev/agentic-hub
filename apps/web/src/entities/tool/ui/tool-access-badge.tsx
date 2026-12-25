import type { ToolAccess } from "@agentic-hub/contracts";
import { Badge } from "@mantine/core";

import { TOOL_ACCESS_LABELS } from "../model/types.ts";

export function ToolAccessBadge({ access }: { access: ToolAccess }) {
  return (
    <Badge variant="light" color={access === "READ" ? "teal" : "orange"} style={{ flexShrink: 0 }}>
      {TOOL_ACCESS_LABELS[access]}
    </Badge>
  );
}
