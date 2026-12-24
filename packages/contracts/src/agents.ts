import { z } from "zod";

import { conversationSchema } from "./ai.ts";
import { idSchema, optionalText, pageSchema, sortSchema } from "./common.ts";

/** Only ACTIVE agents are open to people; a DRAFT is still being written, a DISABLED one was taken out of use. */
export const AGENT_STATUSES = ["DRAFT", "ACTIVE", "DISABLED"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const AGENT_INSTRUCTIONS_MAX = 20_000;
export const AGENT_OUTPUT_TOKENS = { min: 256, max: 32_000, default: 4096 } as const;

/** What decides how an agent answers. */
const behaviour = {
  modelId: z.uuid("Modelni tanlang"),
  instructions: z
    .string()
    .trim()
    .min(1, "Ko'rsatmani kiriting")
    .max(AGENT_INSTRUCTIONS_MAX, `Ko'pi bilan ${AGENT_INSTRUCTIONS_MAX} ta belgi`),
  /** Refuses models outside the ministry's network */
  internalOnly: z.boolean(),
  /** The longest answer, reasoning included */
  maxOutputTokens: z
    .number("Son kiriting")
    .int("Butun son kiriting")
    .min(AGENT_OUTPUT_TOKENS.min, `Kamida ${AGENT_OUTPUT_TOKENS.min}`)
    .max(AGENT_OUTPUT_TOKENS.max, `Ko'pi bilan ${AGENT_OUTPUT_TOKENS.max}`)
};

const agentFields = {
  name: z.string().trim().min(1, "Nomini kiriting").max(100, "Ko'pi bilan 100 ta belgi"),
  description: optionalText(500),
  status: z.enum(AGENT_STATUSES),
  /** Whoever holds one of these roles may use the agent */
  roleIds: z.array(idSchema).max(100),
  ...behaviour
};

export const agentCreateSchema = z.object(agentFields);
export const agentUpdateSchema = z.object({ id: idSchema, ...agentFields });

/** Tries an agent as it is typed now, saved or not. */
export const agentTrySchema = conversationSchema.extend(behaviour);

export const agentListSchema = pageSchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(AGENT_STATUSES).optional(),
  sort: sortSchema(["name", "status", "updatedAt"]).optional()
});
