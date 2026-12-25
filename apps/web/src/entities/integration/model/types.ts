import type { AgentRequestStatus } from "@agentic-hub/contracts";

import type { ApiOutputs } from "@/shared/api";

export type Integration = ApiOutputs["integrations"]["get"];
export type IntegrationSummary = ApiOutputs["integrations"]["list"][number];
export type IntegrationKey = Integration["keys"][number];
export type AgentRequest = ApiOutputs["integrations"]["requests"]["items"][number];

export const REQUEST_STATUS_LABELS: Record<AgentRequestStatus, string> = {
  RUNNING: "Javob bermoqda",
  DONE: "Javob berildi",
  FAILED: "Xatolik",
  CANCELLED: "Uzilgan"
};
