import type { UserStatus } from "@agentic-hub/contracts";

import type { ApiOutputs } from "@/shared/api";

export type User = ApiOutputs["users"]["get"];

export const USER_STATUS_LABELS: Record<UserStatus, string> = { ACTIVE: "Faol", BLOCKED: "Bloklangan" };
