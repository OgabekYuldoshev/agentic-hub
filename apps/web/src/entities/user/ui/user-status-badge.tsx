import type { UserStatus } from "@agentic-hub/contracts";
import { Badge } from "@mantine/core";

import { USER_STATUS_LABELS } from "../model/types.ts";

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return (
    <Badge variant="dot" color={status === "ACTIVE" ? "teal" : "red"}>
      {USER_STATUS_LABELS[status]}
    </Badge>
  );
}
