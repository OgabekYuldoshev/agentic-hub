import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { createdAt, id, updatedAt } from "./columns.ts";

export const agentRequestStatus = pgEnum("agent_request_status", ["RUNNING", "DONE", "FAILED", "CANCELLED"]);

/** Another system that asks agents through the public API. */
export const integrations = pgTable(
  "integrations",
  {
    id: id(),
    name: text().notNull(),
    description: text(),
    isActive: boolean().notNull().default(true),
    requestsPerMinute: integer().notNull(),
    /** Null: no limit */
    tokensPerDay: integer(),
    /** May name the user a question is from; tools then answer as they would to that user */
    actsForUsers: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [uniqueIndex("integrations_name_key").on(sql`lower(${t.name})`)]
);

export const integrationKeys = pgTable(
  "integration_keys",
  {
    id: id(),
    integrationId: uuid()
      .notNull()
      .references(() => integrations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** SHA-256: the key is random and long, so it cannot be guessed back. The key itself is not kept */
    hash: text().notNull(),
    /** Its beginning, to tell the keys apart */
    prefix: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }),
    lastUsedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("integration_keys_hash_key").on(t.hash),
    index("integration_keys_integration_id_idx").on(t.integrationId)
  ]
);

export const integrationAgents = pgTable(
  "integration_agents",
  {
    integrationId: uuid()
      .notNull()
      .references(() => integrations.id, { onDelete: "cascade" }),
    // Restrict: the other system would stop working unnoticed
    agentId: uuid()
      .notNull()
      .references(() => agents.id, { onDelete: "restrict" })
  },
  (t) => [primaryKey({ columns: [t.integrationId, t.agentId] }), index("integration_agents_agent_id_idx").on(t.agentId)]
);

/** One question asked through the API: its cost and its end. Neither the question nor the answer is kept. */
export const agentRequests = pgTable(
  "agent_requests",
  {
    id: id(),
    integrationId: uuid()
      .notNull()
      .references(() => integrations.id, { onDelete: "cascade" }),
    /** The record outlives the agent, so its name is kept too */
    agentId: uuid().references(() => agents.id, { onDelete: "set null" }),
    agentName: text().notNull(),
    status: agentRequestStatus().notNull().default("RUNNING"),
    /** What went wrong, for administrators */
    error: text(),
    inputTokens: integer(),
    outputTokens: integer(),
    toolCalls: integer().notNull().default(0),
    totalMs: integer(),
    createdAt: createdAt()
  },
  (t) => [
    index("agent_requests_integration_idx").on(t.integrationId, t.createdAt),
    index("agent_requests_agent_idx").on(t.agentId, t.createdAt),
    index("agent_requests_created_at_idx").on(t.createdAt)
  ]
);
