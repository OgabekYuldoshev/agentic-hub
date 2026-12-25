import { z } from "zod";

import { AI_PROMPT_MAX, AI_TRY_HISTORY_MAX } from "./ai.ts";
import { idSchema, optionalText, pageSchema } from "./common.ts";

/** Another system of the ministry that asks agents through `/api/v1`. */
export const INTEGRATION_AGENTS_MAX = 50;
/** Two are enough to replace a key without a break; the rest are for test and production */
export const INTEGRATION_KEYS_MAX = 5;
export const INTEGRATION_REQUESTS_PER_MINUTE = { min: 1, max: 1000, default: 30 } as const;
export const INTEGRATION_TOKENS_PER_DAY = { min: 1000, max: 1_000_000_000 } as const;
export const INTEGRATION_KEY_DAYS = [90, 180, 365] as const;

const nameSchema = z.string().trim().min(1, "Nomini kiriting").max(100, "Ko'pi bilan 100 ta belgi");

const details = {
  name: nameSchema,
  description: optionalText(500),
  isActive: z.boolean(),
  requestsPerMinute: z
    .number("Son kiriting")
    .int("Butun son kiriting")
    .min(INTEGRATION_REQUESTS_PER_MINUTE.min, `Kamida ${INTEGRATION_REQUESTS_PER_MINUTE.min}`)
    .max(INTEGRATION_REQUESTS_PER_MINUTE.max, `Ko'pi bilan ${INTEGRATION_REQUESTS_PER_MINUTE.max}`),
  /** Questions and answers together; null: no limit */
  tokensPerDay: z
    .number("Son kiriting")
    .int("Butun son kiriting")
    .min(INTEGRATION_TOKENS_PER_DAY.min, `Kamida ${INTEGRATION_TOKENS_PER_DAY.min}`)
    .max(INTEGRATION_TOKENS_PER_DAY.max, "Juda katta son")
    .nullable(),
  /** May say whose question it is, and so read what other systems show that person */
  actsForUsers: z.boolean()
};

export const integrationCreateSchema = z.object(details);
export const integrationUpdateSchema = z.object({ id: idSchema, ...details });

export const integrationAgentsSchema = z.object({
  id: idSchema,
  agentIds: z.array(idSchema).max(INTEGRATION_AGENTS_MAX, `Ko'pi bilan ${INTEGRATION_AGENTS_MAX} ta agent`)
});

export const integrationKeyCreateSchema = z.object({
  integrationId: idSchema,
  name: nameSchema,
  /** Null: until it is deleted */
  days: z.literal(INTEGRATION_KEY_DAYS).nullable()
});

/** FAILED: the agent could not answer. CANCELLED: the caller hung up before the end. */
export const AGENT_REQUEST_STATUSES = ["RUNNING", "DONE", "FAILED", "CANCELLED"] as const;
export type AgentRequestStatus = (typeof AGENT_REQUEST_STATUSES)[number];

export const INTEGRATION_REPORT_DAYS = [1, 7, 30] as const;

export const integrationReportSchema = z.object({ id: idSchema, days: z.literal(INTEGRATION_REPORT_DAYS) });

/** `id`: whose requests, an integration's or an agent's */
export const agentRequestListSchema = pageSchema.extend({
  id: idSchema,
  status: z.enum(AGENT_REQUEST_STATUSES).optional()
});

/** What the public API takes. Its field names are a promise to other teams: add to them, never rename. */
export const answerRequestSchema = z.strictObject({
  question: z
    .string()
    .trim()
    .min(1, "Savol bo'sh")
    .max(AI_PROMPT_MAX, `Ko'pi bilan ${AI_PROMPT_MAX} ta belgi`)
    .meta({ description: "Foydalanuvchi savoli" }),
  history: z
    .array(z.strictObject({ question: z.string().min(1).max(AI_PROMPT_MAX), answer: z.string().min(1).max(50_000) }))
    .max(AI_TRY_HISTORY_MAX, `Ko'pi bilan ${AI_TRY_HISTORY_MAX} ta savol-javob`)
    .default([])
    .meta({ description: "Suhbatning oldingi savol-javoblari, eskisidan yangisiga. Server suhbatni saqlamaydi" }),
  user: z
    .strictObject({
      // It travels in an HTTP header
      id: z.string().regex(/^[\x21-\x7e]{1,200}$/, "1-200 ta lotin belgisi, bo'sh joysiz")
    })
    .optional()
    .meta({ description: "Savol kim nomidan berilyapti. Faqat bunga ruxsati bor integratsiyalar yuboradi" }),
  stream: z.boolean().default(false).meta({ description: "true: javob SSE oqimi bo'lib keladi" })
});

/** Every failure of the public API: its HTTP status and what people read. */
export const PUBLIC_API_ERRORS = {
  INVALID_REQUEST: [400, "So'rov noto'g'ri tuzilgan"],
  INVALID_KEY: [401, "API kalit yo'q, noto'g'ri yoki muddati tugagan"],
  INTEGRATION_DISABLED: [403, "Integratsiya o'chirib qo'yilgan"],
  USER_NOT_ALLOWED: [403, "Integratsiyaga foydalanuvchi nomidan so'rashga ruxsat berilmagan"],
  FOREIGN_ORIGIN: [403, "So'rov brauzerdan yuborilgan. API faqat serverdan chaqiriladi"],
  AGENT_NOT_FOUND: [404, "Agent topilmadi, faol emas yoki integratsiyaga biriktirilmagan"],
  PAYLOAD_TOO_LARGE: [413, "So'rov hajmi 1 MB dan katta"],
  RATE_LIMITED: [429, "Daqiqalik so'rovlar limiti tugadi"],
  DAILY_LIMIT_REACHED: [429, "Kunlik token limiti tugadi"],
  INTERNAL_ERROR: [500, "Kutilmagan xatolik yuz berdi"],
  AGENT_UNAVAILABLE: [503, "Agent hozir javob bera olmadi, birozdan so'ng qayta urinib ko'ring"]
} as const satisfies Record<string, readonly [number, string]>;
export type PublicApiErrorCode = keyof typeof PUBLIC_API_ERRORS;

export interface PublicSource {
  /** The answer refers to it as [1], [2]… */
  number: number;
  document: string;
  page: number | null;
  heading: string | null;
  text: string;
}

export interface PublicToolCall {
  title: string;
  system: string;
  ok: boolean;
}

export interface PublicAnswer {
  requestId: string;
  answer: string;
  /** Cut at the agent's limit of length */
  truncated: boolean;
  sources: PublicSource[];
  tools: PublicToolCall[];
  usage: { inputTokens: number | null; outputTokens: number | null };
}

/** The events of a streamed answer by name. `done` or `error` is always the last one. */
export interface PublicEvents {
  sources: { sources: PublicSource[] };
  tool: PublicToolCall;
  text: { text: string };
  done: Pick<PublicAnswer, "requestId" | "truncated" | "usage">;
  error: { code: PublicApiErrorCode; message: string; requestId: string };
}
