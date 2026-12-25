import { type Executor, schema } from "@agentic-hub/db";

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
  | "ROLE_PERMISSIONS_CHANGED"
  | "AI_PROVIDER_CREATED"
  | "AI_PROVIDER_UPDATED"
  | "AI_PROVIDER_DELETED"
  | "AI_MODEL_CREATED"
  | "AI_MODEL_UPDATED"
  | "AI_MODEL_DELETED"
  | "AGENT_CREATED"
  | "AGENT_UPDATED"
  | "AGENT_DELETED"
  | "KNOWLEDGE_BASE_CREATED"
  | "KNOWLEDGE_BASE_UPDATED"
  | "KNOWLEDGE_BASE_DELETED"
  | "KNOWLEDGE_MODEL_CHANGED"
  | "KNOWLEDGE_DOCUMENT_ADDED"
  | "KNOWLEDGE_DOCUMENT_DELETED"
  | "TOOL_SERVER_CREATED"
  | "TOOL_SERVER_UPDATED"
  | "TOOL_SERVER_DELETED"
  | "TOOL_SERVER_SYNCED"
  | "TOOL_CREATED"
  | "TOOL_UPDATED"
  | "TOOL_DELETED"
  | "INTEGRATION_CREATED"
  | "INTEGRATION_UPDATED"
  | "INTEGRATION_DELETED"
  | "INTEGRATION_KEY_CREATED"
  | "INTEGRATION_KEY_DELETED";

interface AuditEntry {
  action: AuditAction;
  entity: {
    type:
      | "User"
      | "Role"
      | "AiProvider"
      | "AiModel"
      | "Agent"
      | "KnowledgeBase"
      | "KnowledgeDocument"
      | "ToolServer"
      | "Tool"
      | "Integration";
    id: string;
    label: string;
  };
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
    actorLabel: actor.email,
    details
  });
}

export function diff(before: Iterable<string>, after: Iterable<string>) {
  const old = new Set(before);
  const next = new Set(after);
  return { added: [...next.difference(old)].sort(), removed: [...old.difference(next)].sort() };
}
