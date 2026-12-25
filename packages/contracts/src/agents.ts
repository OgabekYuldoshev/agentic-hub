import { z } from "zod";

import { conversationSchema } from "./ai.ts";
import { idSchema, optionalText, pageSchema, sortSchema } from "./common.ts";
import { AGENT_KNOWLEDGE_BASES_MAX } from "./knowledge.ts";
import { AGENT_TOOLS_MAX } from "./tools.ts";

/** Only ACTIVE agents are open to people; a DRAFT is still being written, a DISABLED one was taken out of use. */
export const AGENT_STATUSES = ["DRAFT", "ACTIVE", "DISABLED"] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const AGENT_INSTRUCTIONS_MAX = 20_000;
export const AGENT_OUTPUT_TOKENS = { min: 256, max: 32_000, default: 4096 } as const;

const modelId = z.uuid("Modelni tanlang");

/** What an agent is, in the drawer that makes and edits it. */
const details = {
  name: z.string().trim().min(1, "Nomini kiriting").max(100, "Ko'pi bilan 100 ta belgi"),
  description: optionalText(500),
  status: z.enum(AGENT_STATUSES),
  modelId
};

/** How an agent answers, on its own page. */
const behaviour = {
  instructions: z
    .string()
    .trim()
    .min(1, "Ko'rsatmani kiriting")
    .max(AGENT_INSTRUCTIONS_MAX, `Ko'pi bilan ${AGENT_INSTRUCTIONS_MAX} ta belgi`),
  /** Refuses models outside the ministry's network */
  internalOnly: z.boolean(),
  /** Where the agent looks for its answers; none: it answers by the instructions alone */
  knowledgeBaseIds: z
    .array(idSchema)
    .max(AGENT_KNOWLEDGE_BASES_MAX, `Ko'pi bilan ${AGENT_KNOWLEDGE_BASES_MAX} ta baza`),
  /** What it may ask other systems */
  toolIds: z.array(idSchema).max(AGENT_TOOLS_MAX, `Ko'pi bilan ${AGENT_TOOLS_MAX} ta tool`),
  /** The longest answer, reasoning included */
  maxOutputTokens: z
    .number("Son kiriting")
    .int("Butun son kiriting")
    .min(AGENT_OUTPUT_TOKENS.min, `Kamida ${AGENT_OUTPUT_TOKENS.min}`)
    .max(AGENT_OUTPUT_TOKENS.max, `Ko'pi bilan ${AGENT_OUTPUT_TOKENS.max}`)
};

/** A new agent has no instructions yet, so nobody can use it. */
export const agentCreateSchema = z.object(details);
export const agentUpdateSchema = z.object({ id: idSchema, ...details });

/** Only what is given changes: the page saves what is attached apart from what is typed. */
export const agentConfigureSchema = z.object(behaviour).partial().extend({ id: idSchema });

/** Tries an agent as it is typed now, saved or not. */
export const agentTrySchema = conversationSchema.extend({ modelId, ...behaviour });

export const agentListSchema = pageSchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(AGENT_STATUSES).optional(),
  sort: sortSchema(["name", "status", "updatedAt"]).optional()
});

/** One day is shown by the hour, longer periods by the day. */
export const AGENT_STATISTICS_DAYS = [1, 7, 30, 90] as const;
/** The period of the list of agents */
export const AGENT_USAGE_DAYS = 30;

export const agentStatisticsSchema = z.object({ id: idSchema, days: z.literal(AGENT_STATISTICS_DAYS) });
