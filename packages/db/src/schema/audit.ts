import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { createdAt, id } from "./columns.ts";

/** Who changed what. No foreign keys: a record outlives the user and the thing it is about. */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    action: text().notNull(),
    entityType: text().notNull(),
    entityId: text().notNull(),
    entityLabel: text().notNull(),
    actorId: uuid(),
    actorLabel: text(),
    details: jsonb().$type<Record<string, unknown>>(),
    createdAt: createdAt()
  },
  (t) => [
    index("audit_logs_entity_idx").on(t.entityType, t.entityId, t.createdAt),
    index("audit_logs_created_at_idx").on(t.createdAt)
  ]
);
