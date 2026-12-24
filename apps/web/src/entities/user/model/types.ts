import type { UserStatus } from "@adliya/contracts";

import type { ApiOutputs } from "@/shared/api";

export type User = ApiOutputs["users"]["get"];

export const USER_STATUS_LABELS: Record<UserStatus, string> = { ACTIVE: "Faol", BLOCKED: "Bloklangan" };
