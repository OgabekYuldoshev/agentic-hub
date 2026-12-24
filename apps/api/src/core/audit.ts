import { type Executor, schema } from "@adliya/db";

import type { Actor } from "./actor.ts";

type AuditAction =
  | "USER_CREATED"
  | "USER_UPDATED"
  | "USER_DELETED"
  | "USER_BLOCKED"
  | "USER_UNBLOCKED"
  | "USER_ROLES_CHANGED"
  | "PASSWORD_RESET"
  | "PASSWORD_CHANGED"
  | "ROLE_CREATED"
  | "ROLE_UPDATED"
  | "ROLE_DELETED"
  | "ROLE_PERMISSIONS_CHANGED";

interface AuditEntry {
  action: AuditAction;
  entity: { type: "User" | "Role"; id: string; label: string };
  details?: Record<string, unknown>;
}

/** Call with the transaction of the change itself: neither is saved without the other. */
export async function recordAudit(db: Executor, actor: Actor, { action, entity, details }: AuditEntry): Promise<void> {
  await db.insert(schema.auditLogs).values({
    action,
    entityType: entity.type,
    entityId: entity.id,
    entityLabel: entity.label,
    actorId: actor.id,
    actorLabel: actor.username,
    details
  });
}

export function diff(before: Iterable<string>, after: Iterable<string>) {
  const old = new Set(before);
  const next = new Set(after);
  return { added: [...next.difference(old)].sort(), removed: [...old.difference(next)].sort() };
}
