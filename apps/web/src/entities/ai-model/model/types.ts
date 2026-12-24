import type { AiProviderKind } from "@adliya/contracts";

import type { ApiOutputs } from "@/shared/api";

export type AiModel = ApiOutputs["ai"]["models"]["list"][number];
export type AiProvider = ApiOutputs["ai"]["providers"]["list"][number];

export const AI_PROVIDER_KIND_LABELS: Record<AiProviderKind, string> = {
  "openai-compatible": "OpenAI-mos server",
  anthropic: "Claude (Anthropic)"
};
