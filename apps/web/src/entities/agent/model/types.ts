import type { AgentStatus } from "@agentic-hub/contracts";

import type { ApiOutputs } from "@/shared/api";

export type Agent = ApiOutputs["agents"]["get"];
/** An agent as a list shows it: without its instructions. */
export type AgentSummary = ApiOutputs["agents"]["list"]["items"][number];

export const AGENT_STATUS_LABELS: Record<AgentStatus, string> = {
  DRAFT: "Qoralama",
  ACTIVE: "Faol",
  DISABLED: "O'chiq"
};
