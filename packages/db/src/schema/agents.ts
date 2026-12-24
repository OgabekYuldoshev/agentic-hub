import { sql } from "drizzle-orm";
import { boolean, index, integer, pgEnum, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { roles } from "./access.ts";
import { aiModels } from "./ai.ts";
import { createdAt, id, updatedAt } from "./columns.ts";

export const agentStatus = pgEnum("agent_status", ["DRAFT", "ACTIVE", "DISABLED"]);

/** An assistant for one subject. Its knowledge and tools will belong to it alone. */
export const agents = pgTable(
  "agents",
  {
    id: id(),
    name: text().notNull(),
    description: text(),
    status: agentStatus().notNull().default("DRAFT"),
    // Restrict: an agent without a model would stop answering unnoticed
    modelId: uuid()
      .notNull()
      .references(() => aiModels.id, { onDelete: "restrict" }),
    /** The text in force; `agent_instructions` holds it too, with all before it. Empty at version 0: not written yet */
    instructions: text().notNull(),
    version: integer().notNull().default(1),
    internalOnly: boolean().notNull(),
    maxOutputTokens: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [uniqueIndex("agents_name_key").on(sql`lower(${t.name})`), index("agents_model_id_idx").on(t.modelId)]
);

/** Every text an agent has worked by. Never changed: going back to an old one adds it again as the newest. */
export const agentInstructions = pgTable(
  "agent_instructions",
  {
    agentId: uuid()
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    instructions: text().notNull(),
    /** As in the audit log, it outlives the user */
    authorLabel: text().notNull(),
    createdAt: createdAt()
  },
  (t) => [primaryKey({ columns: [t.agentId, t.version] })]
);

/** Who may use an agent. */
export const agentRoles = pgTable(
  "agent_roles",
  {
    agentId: uuid()
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    roleId: uuid()
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" })
  },
  (t) => [primaryKey({ columns: [t.agentId, t.roleId] }), index("agent_roles_role_id_idx").on(t.roleId)]
);
