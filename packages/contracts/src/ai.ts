import { z } from "zod";

import { idSchema } from "./common.ts";
import type { KnowledgePassage } from "./knowledge.ts";

/** How the API talks to a provider. `openai-compatible` covers local servers: Ollama, vLLM, LM Studio. */
export const AI_PROVIDER_KINDS = ["openai-compatible", "anthropic"] as const;
export type AiProviderKind = (typeof AI_PROVIDER_KINDS)[number];

/** CHAT models answer. EMBEDDING ones only turn texts into vectors, for the search in knowledge bases. */
export const AI_MODEL_PURPOSES = ["CHAT", "EMBEDDING"] as const;
export type AiModelPurpose = (typeof AI_MODEL_PURPOSES)[number];

export const AI_PROMPT_MAX = 4000;
/** Questions with their answers that go along with a new question */
export const AI_TRY_HISTORY_MAX = 20;
/** More than a trial answer can hold at its token limit */
const AI_ANSWER_MAX = 50_000;

const nameSchema = z.string().trim().min(1, "Nomini kiriting").max(100, "Ko'pi bilan 100 ta belgi");

/** Empty means the provider's own address, which only `anthropic` has. */
const baseUrlSchema = z
  .string()
  .trim()
  .max(500, "Ko'pi bilan 500 ta belgi")
  .transform((value) => value.replace(/\/+$/, "") || null)
  .refine(
    // No login, query or fragment: paths are appended to it
    (value) => value === null || (/^https?:\/\/[^\s@?#]+$/i.test(value) && z.url().safeParse(value).success),
    "Manzil noto'g'ri. Namuna: http://localhost:11434/v1"
  );

/** Tokens (JWT) run to thousands of characters. Servers take about 8 KB of headers, and the key is one of them */
const SECRET_MAX = 7000;

/** A key or a token as it is typed. Empty means "none". */
export const secretSchema = z
  .string()
  .trim()
  .max(SECRET_MAX, `Ko'pi bilan ${SECRET_MAX} ta belgi`)
  // It travels in an HTTP header
  .regex(/^[\x21-\x7e]*$/, "Kalitda bo'sh joy yoki noto'g'ri belgi bor");

const providerDetails = {
  name: nameSchema,
  baseUrl: baseUrlSchema,
  /** Data leaves the ministry's network. Always true for `anthropic`. */
  isExternal: z.boolean(),
  isActive: z.boolean()
};

export const aiProviderCreateSchema = z
  .object({
    ...providerDetails,
    kind: z.enum(AI_PROVIDER_KINDS),
    /** Empty means "no key" */
    apiKey: secretSchema
  })
  .superRefine((provider, ctx) => {
    if (provider.kind === "openai-compatible" && provider.baseUrl === null)
      ctx.addIssue({ code: "custom", path: ["baseUrl"], message: "Server manzilini kiriting" });
    if (provider.kind === "anthropic" && provider.apiKey === "")
      ctx.addIssue({ code: "custom", path: ["apiKey"], message: "API kalitni kiriting" });
  });

/** The kind never changes after creation. */
export const aiProviderUpdateSchema = z.object({
  id: idSchema,
  ...providerDetails,
  /** Omitted keeps the saved key, empty removes it */
  apiKey: secretSchema.optional()
});

const modelDetails = {
  name: nameSchema,
  /** The provider's own name of the model, e.g. `qwen3.5:9b` */
  modelId: z.string().trim().min(1, "Modelni kiriting").max(200, "Ko'pi bilan 200 ta belgi"),
  /** In tokens; null when unknown */
  contextWindow: z.number().int().min(1, "Musbat son kiriting").max(100_000_000, "Juda katta son").nullable(),
  supportsTools: z.boolean(),
  supportsVision: z.boolean(),
  isActive: z.boolean()
};

export const aiModelCreateSchema = z.object({
  providerId: z.uuid("Ulanishni tanlang"),
  purpose: z.enum(AI_MODEL_PURPOSES),
  ...modelDetails
});

/** A model stays with its provider: moving it could send its data to another place unnoticed. Nor does its purpose change. */
export const aiModelUpdateSchema = z.object({ id: idSchema, ...modelDetails });

/** What a trial run is asked. */
export const conversationSchema = z.object({
  /** The conversation so far, oldest first: the server keeps none of it */
  history: z
    .array(z.object({ prompt: z.string().min(1).max(AI_PROMPT_MAX), answer: z.string().min(1).max(AI_ANSWER_MAX) }))
    .max(AI_TRY_HISTORY_MAX)
    .default([]),
  prompt: z.string().trim().min(1, "Savolni kiriting").max(AI_PROMPT_MAX, `Ko'pi bilan ${AI_PROMPT_MAX} ta belgi`)
});

export const aiModelTrySchema = conversationSchema.extend({
  id: idSchema,
  /** How the model should behave; empty means "no instructions" */
  instructions: z.string().trim().max(AI_PROMPT_MAX, `Ko'pi bilan ${AI_PROMPT_MAX} ta belgi`).default("")
});

/** What a trial run streams. `error` comes as an event, after the text that had already arrived. */
export type AiTryEvent =
  /** What an agent found in its knowledge bases, in the order the answer cites them: [1], [2]… */
  | { type: "sources"; sources: KnowledgePassage[] }
  | { type: "thinking" }
  /** An agent asked another system; the answer comes as `tool-result` with the same `callId` */
  | { type: "tool-call"; callId: string; title: string; serverName: string; input?: unknown }
  | { type: "tool-result"; callId: string; ok: boolean; output: string; ms: number }
  | { type: "text"; text: string }
  | {
      type: "done";
      /** The answer was cut at the token limit */
      truncated: boolean;
      inputTokens: number | null;
      outputTokens: number | null;
      /** Until the first word of the answer; null when there was none */
      firstTextMs: number | null;
      totalMs: number;
    }
  | { type: "error"; message: string };
