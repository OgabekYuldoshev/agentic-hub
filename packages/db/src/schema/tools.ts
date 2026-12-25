import type { ToolRequest } from "@agentic-hub/contracts";
import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgEnum, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { createdAt, id, updatedAt } from "./columns.ts";

export const toolServerKind = pgEnum("tool_server_kind", ["mcp", "rest"]);
export const toolAuthKind = pgEnum("tool_auth_kind", ["none", "bearer", "header"]);
export const toolAccess = pgEnum("tool_access", ["READ", "WRITE"]);

/** Another system agents may ask: an MCP server or a REST API. */
export const toolServers = pgTable(
  "tool_servers",
  {
    id: id(),
    name: text().notNull(),
    kind: toolServerKind().notNull(),
    /** MCP: the one address of the server. REST: the domains its tools may call, and the only ones the key goes to */
    baseUrls: text().array().notNull(),
    authKind: toolAuthKind().notNull(),
    authHeader: text(),
    /** Sealed by the API (see secret-box.ts), never sent to a client */
    secretSealed: text(),
    /** Told whose question it is through this header; null: the system answers all alike */
    userHeader: text(),
    /** What agents send there leaves the ministry's network */
    isExternal: boolean().notNull(),
    /** What it answers may not leave the network either */
    internalOnly: boolean().notNull(),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [uniqueIndex("tool_servers_name_key").on(sql`lower(${t.name})`)]
);

/** Models are shown what is written here, never what a server says at the moment: an administrator has seen it. */
export const tools = pgTable(
  "tools",
  {
    id: id(),
    serverId: uuid()
      .notNull()
      .references(() => toolServers.id, { onDelete: "cascade" }),
    /** As the system calls it */
    name: text().notNull(),
    title: text().notNull(),
    description: text().notNull(),
    /** JSON Schema of the arguments */
    inputSchema: jsonb().$type<Record<string, unknown>>().notNull(),
    /** REST only: how the arguments become a request */
    request: jsonb().$type<ToolRequest>(),
    access: toolAccess().notNull(),
    /**
     * What it answers belongs to the owner of the key or to the named user. Closed to integrations until somebody says
     * otherwise, unless they name the user and the system takes the name
     */
    isPersonal: boolean().notNull().default(true),
    /** MCP only: what the server itself says of it */
    declaredReadOnly: boolean().notNull().default(false),
    /** MCP only: the server does not list it any more, but agents still have it */
    isMissing: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [uniqueIndex("tools_name_key").on(t.serverId, t.name)]
);

export const agentTools = pgTable(
  "agent_tools",
  {
    agentId: uuid()
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    // Restrict: agents would lose their abilities unnoticed
    toolId: uuid()
      .notNull()
      .references(() => tools.id, { onDelete: "restrict" })
  },
  (t) => [primaryKey({ columns: [t.agentId, t.toolId] }), index("agent_tools_tool_id_idx").on(t.toolId)]
);
