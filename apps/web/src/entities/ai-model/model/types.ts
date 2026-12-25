import type { AiModelPurpose, AiProviderKind } from "@agentic-hub/contracts";

import type { ApiOutputs } from "@/shared/api";

export type AiModel = ApiOutputs["ai"]["models"]["list"][number];
export type AiProvider = ApiOutputs["ai"]["providers"]["list"][number];

export const AI_MODEL_PURPOSE_LABELS: Record<AiModelPurpose, string> = {
  CHAT: "Javob beruvchi",
  EMBEDDING: "Embedding"
};

export const AI_PROVIDER_KIND_LABELS: Record<AiProviderKind, string> = {
  "openai-compatible": "OpenAI-mos server",
  anthropic: "Claude (Anthropic)"
};
