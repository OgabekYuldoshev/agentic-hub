import type { AiProviderKind } from "@adliya/contracts";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, type EmbeddingModel, type LanguageModel } from "ai";
import { z } from "zod";

import { AppError } from "../../core/errors.ts";

const ANTHROPIC_URL = "https://api.anthropic.com/v1";
const LIST_TIMEOUT_MS = 10_000;

/** Everything needed to call a provider, with the key in the clear: never return it from a service. */
export interface ProviderAccess {
  kind: AiProviderKind;
  baseUrl: string | null;
  apiKey: string | null;
}

/** A redirect could carry the key and the prompt to another server. */
const strictFetch: typeof fetch = (input, init) => fetch(input, { ...init, redirect: "error" });

/** The only place that knows the providers apart: everything else works with the AI SDK's `LanguageModel`. */
export function languageModel({ kind, baseUrl, apiKey }: ProviderAccess, modelId: string): LanguageModel {
  if (kind === "anthropic") {
    // Both are always given: the SDK would otherwise read ANTHROPIC_* from the environment
    return createAnthropic({ baseURL: anthropicUrl(baseUrl), apiKey: requireKey(apiKey), fetch: strictFetch })(modelId);
  }
  return createOpenAICompatible({
    name: "openai-compatible",
    baseURL: requireUrl(baseUrl),
    apiKey: apiKey ?? undefined,
    includeUsage: true,
    fetch: strictFetch
  })(modelId);
}

/** Turns texts into vectors. Claude has no such models. */
export function embeddingModel({ kind, baseUrl, apiKey }: ProviderAccess, modelId: string): EmbeddingModel {
  if (kind === "anthropic") throw new AppError("AI_MODEL_WRONG_PURPOSE");
  return createOpenAICompatible({
    name: "embeddings",
    baseURL: requireUrl(baseUrl),
    apiKey: apiKey ?? undefined,
    fetch: strictFetch
  }).embeddingModel(modelId);
}

const modelListSchema = z.object({ data: z.array(z.object({ id: z.string() })) });

/** The provider's own names of its models. Also proves that the address and the key work. */
export async function listProviderModels({ kind, baseUrl, apiKey }: ProviderAccess): Promise<string[]> {
  const request =
    kind === "anthropic"
      ? {
          url: `${anthropicUrl(baseUrl)}/models?limit=1000`,
          headers: { "x-api-key": requireKey(apiKey), "anthropic-version": "2023-06-01" }
        }
      : { url: `${requireUrl(baseUrl)}/models`, headers: apiKey ? { authorization: `Bearer ${apiKey}` } : undefined };

  let body: unknown;
  try {
    const response = await strictFetch(request.url, {
      headers: request.headers,
      signal: AbortSignal.timeout(LIST_TIMEOUT_MS)
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new AppError("AI_UNAVAILABLE", { detail: describeStatus(response.status) });
    }
    body = await response.json();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("AI_UNAVAILABLE", { detail: describeFailure(error) });
  }
  const models = modelListSchema.safeParse(body);
  if (!models.success) throw new AppError("AI_UNAVAILABLE", { detail: "javob modellar ro'yxatiga o'xshamaydi" });
  return models.data.data.map(({ id }) => id).sort();
}

/** What went wrong with a provider, for an administrator. */
export function describeFailure(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error && error.name === "TimeoutError") return "server belgilangan vaqtda javob bermadi";
  if (error instanceof SyntaxError) return "server tushunarsiz javob qaytardi (manzilni tekshiring)";
  if (APICallError.isInstance(error)) {
    if (error.statusCode === undefined) return "serverga ulanib bo'lmadi";
    // The provider's words tell what a status cannot: no credit left, an unknown option, a too long prompt
    return `${describeStatus(error.statusCode)}. ${error.message.slice(0, 300)}`;
  }
  // `fetch` hides the reason (refused, unknown host, a redirect) in the cause
  if (error instanceof TypeError) return "serverga ulanib bo'lmadi";
  return "kutilmagan xatolik";
}

function describeStatus(status: number): string {
  if (status === 401 || status === 403) return `API kalit noto'g'ri yoki ruxsati yo'q (${status})`;
  if (status === 404) return "manzil yoki model topilmadi (404)";
  if (status === 429) return "so'rovlar limiti tugagan (429)";
  return status >= 500 ? `serverning o'zida xatolik (${status})` : `server so'rovni rad etdi (${status})`;
}

function requireKey(apiKey: string | null): string {
  if (!apiKey) throw new AppError("AI_KEY_REQUIRED", { field: "apiKey" });
  return apiKey;
}

function requireUrl(baseUrl: string | null): string {
  if (!baseUrl) throw new AppError("AI_BASE_URL_REQUIRED", { field: "baseUrl" });
  return withApiPath(baseUrl);
}

const anthropicUrl = (baseUrl: string | null) => (baseUrl ? withApiPath(baseUrl) : ANTHROPIC_URL);

/** People paste the bare address of a server (`http://localhost:11434`), while its API lives under `/v1`. */
const withApiPath = (baseUrl: string) => (new URL(baseUrl).pathname === "/" ? `${baseUrl}/v1` : baseUrl);
