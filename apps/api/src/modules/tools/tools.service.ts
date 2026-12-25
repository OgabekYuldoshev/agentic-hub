import { randomUUID } from "node:crypto";
import type {
  ToolAccess,
  ToolAuthKind,
  ToolRequest,
  ToolServerKind,
  toolAccessSchema,
  toolCreateSchema,
  toolPersonalSchema,
  toolServerCreateSchema,
  toolServerUpdateSchema,
  toolUpdateSchema
} from "@agentic-hub/contracts";
import { type Database, type Executor, schema, type Transaction } from "@agentic-hub/db";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { z } from "zod";

import type { Actor } from "../../core/actor.ts";
import { recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import { originOf } from "../../core/outgoing.ts";
import type { SecretBox } from "../../core/secret-box.ts";
import { listMcpTools, type McpTool } from "./mcp.ts";
import { inputSchemaOf } from "./rest.ts";
import { accessOf, describeToolFailure } from "./server-access.ts";

const { agents, agentTools, tools, toolServers } = schema;

type ServerRow = typeof toolServers.$inferSelect;

export interface ToolView {
  id: string;
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Null for the tools of an MCP server */
  request: ToolRequest | null;
  access: ToolAccess;
  /** Closed to integrations that do not name the user */
  isPersonal: boolean;
  isMissing: boolean;
  /** Who may call it */
  agents: { id: string; name: string }[];
}

export interface ToolServerView {
  id: string;
  name: string;
  kind: ToolServerKind;
  baseUrls: string[];
  authKind: ToolAuthKind;
  authHeader: string | null;
  userHeader: string | null;
  /** The key itself never leaves the server */
  hasSecret: boolean;
  isExternal: boolean;
  internalOnly: boolean;
  isActive: boolean;
  toolCount: number;
  /** Of those, how many agents may be given */
  readableCount: number;
  agents: { id: string; name: string }[];
}

export interface ToolSyncResult {
  total: number;
  added: number;
  /** Gone from the server */
  removed: number;
  /** Not read-only any more by the server's word: agents have lost them */
  closed: string[];
}

function explainViolation(error: unknown): never {
  const constraint = violatedConstraint(error);
  if (constraint === "tool_servers_name_key") throw new AppError("TOOL_SERVER_NAME_TAKEN", { field: "name" });
  if (constraint === "tools_name_key") throw new AppError("TOOL_NAME_TAKEN", { field: "name" });
  throw error;
}

const namesOf = (rows: { name: string }[]) => [...new Set(rows.map(({ name }) => name))].slice(0, 3).join(", ");

const uniqueAgents = (rows: { id: string; name: string }[]) => [
  ...new Map(rows.map(({ id, name }) => [id, { id, name }])).values()
];

/** What is kept of a tool an MCP server lists. */
const definitionOf = (tool: McpTool) => ({
  name: tool.name,
  title: (tool.title ?? tool.annotations?.title ?? tool.name).slice(0, 200),
  description: (tool.description ?? tool.title ?? tool.name).slice(0, 4000),
  inputSchema: { ...tool.inputSchema, type: "object" } as Record<string, unknown>,
  declaredReadOnly: tool.annotations?.readOnlyHint === true
});

/** Of a REST API only the domains matter: its tools hold whole addresses. */
const addressesOf = (kind: ToolServerKind, urls: string[]) =>
  kind === "mcp" ? urls : [...new Set(urls.map((url) => new URL(url).origin))];

const headersOf = (authKind: ToolAuthKind, authHeader: string, userHeader: string) => ({
  authHeader: authKind === "header" ? authHeader : null,
  userHeader: userHeader || null
});

function requireKnownAddress(server: ServerRow, { url }: ToolRequest): void {
  const { origin } = new URL(url);
  if (!server.baseUrls.includes(origin))
    throw new AppError("TOOL_ADDRESS_UNKNOWN", { field: "request.url", detail: origin });
}

export function createToolsService(db: Database, secrets: SecretBox) {
  const usersOf = (executor: Executor, where: ReturnType<typeof and>) =>
    executor
      .select({
        toolId: tools.id,
        serverId: tools.serverId,
        id: agents.id,
        name: agents.name,
        internalOnly: agents.internalOnly
      })
      .from(agentTools)
      .innerJoin(tools, eq(tools.id, agentTools.toolId))
      .innerJoin(agents, eq(agents.id, agentTools.agentId))
      .where(where)
      .orderBy(asc(agents.name));

  async function describe(rows: ServerRow[]): Promise<ToolServerView[]> {
    const ids = rows.map(({ id }) => id);
    const [owned, users] = await Promise.all([
      db.select({ serverId: tools.serverId, access: tools.access }).from(tools).where(inArray(tools.serverId, ids)),
      usersOf(db, inArray(tools.serverId, ids))
    ]);
    return rows.map(({ secretSealed, createdAt: _, updatedAt: __, ...server }) => {
      const own = owned.filter(({ serverId }) => serverId === server.id);
      return {
        ...server,
        hasSecret: secretSealed !== null,
        toolCount: own.length,
        readableCount: own.filter(({ access }) => access === "READ").length,
        agents: uniqueAgents(users.filter(({ serverId }) => serverId === server.id))
      };
    });
  }

  async function getServer(id: string): Promise<ToolServerView> {
    const [view] = await describe(await db.select().from(toolServers).where(eq(toolServers.id, id)));
    if (!view) throw new AppError("TOOL_SERVER_NOT_FOUND");
    return view;
  }

  async function lockServer(tx: Transaction, id: string) {
    const [server] = await tx.select().from(toolServers).where(eq(toolServers.id, id)).for("update");
    if (!server) throw new AppError("TOOL_SERVER_NOT_FOUND");
    return { server, entity: { type: "ToolServer" as const, id, label: server.name } };
  }

  async function lockTool(tx: Transaction, id: string) {
    const [tool] = await tx.select().from(tools).where(eq(tools.id, id)).for("update");
    if (!tool) throw new AppError("TOOL_NOT_FOUND");
    return { tool, entity: { type: "Tool" as const, id, label: tool.title } };
  }

  /** Agents check the other direction (`agent-tools.ts`). */
  async function checkUsers(tx: Transaction, id: string, next: { isExternal: boolean; internalOnly: boolean }) {
    const users = await usersOf(tx, eq(tools.serverId, id));
    const outside = users.filter(({ internalOnly }) => !internalOnly);
    if (next.internalOnly && outside.length > 0)
      throw new AppError("TOOL_NEEDS_INTERNAL_AGENT", { field: "internalOnly", detail: namesOf(outside) });
    const inside = users.filter(({ internalOnly }) => internalOnly);
    if (next.isExternal && inside.length > 0)
      throw new AppError("TOOL_OUTSIDE_NETWORK", { field: "isExternal", detail: namesOf(inside) });
  }

  async function requireAddressesKept(tx: Transaction, id: string, baseUrls: string[]): Promise<void> {
    const owned = await tx
      .select({ title: tools.title, request: tools.request })
      .from(tools)
      .where(eq(tools.serverId, id));
    const left = owned.filter(({ request }) => request && !baseUrls.includes(new URL(request.url).origin));
    if (left.length > 0)
      throw new AppError("TOOL_ADDRESS_IN_USE", {
        field: "baseUrls",
        detail: namesOf(left.map(({ title }) => ({ name: title })))
      });
  }

  /** The sealed key to save; `undefined` leaves the saved one. */
  function nextSecret(
    server: ServerRow,
    { authKind, baseUrls, secret }: { authKind: ToolAuthKind; baseUrls: string[]; secret?: string }
  ): string | null | undefined {
    if (authKind === "none") return null;
    if (secret) return secrets.seal(secret, server.id);
    if (server.secretSealed === null || secret === "") throw new AppError("TOOL_SECRET_REQUIRED", { field: "secret" });
    // Otherwise anybody who may edit systems could send the saved key to a server of their own
    const known = server.baseUrls.map(originOf);
    if (baseUrls.some((url) => !known.includes(originOf(url))))
      throw new AppError("TOOL_SECRET_REQUIRED", { field: "secret", detail: "yangi manzil qo'shildi" });
    return undefined;
  }

  return {
    getServer,

    /** All of them: there are only a few. */
    listServers: async (): Promise<ToolServerView[]> =>
      describe(await db.select().from(toolServers).orderBy(asc(toolServers.name))),

    async createServer(
      actor: Actor,
      { secret, authHeader, userHeader, ...details }: z.output<typeof toolServerCreateSchema>
    ): Promise<ToolServerView> {
      const id = randomUUID();
      const baseUrls = addressesOf(details.kind, details.baseUrls);
      const values = { ...details, baseUrls, ...headersOf(details.authKind, authHeader, userHeader) };
      await db
        .transaction(async (tx) => {
          await tx.insert(toolServers).values({
            id,
            ...values,
            secretSealed: details.authKind === "none" ? null : secrets.seal(secret, id)
          });
          await recordAudit(tx, actor, {
            action: "TOOL_SERVER_CREATED",
            entity: { type: "ToolServer", id, label: details.name },
            details: values
          });
        })
        .catch(explainViolation);
      return getServer(id);
    },

    async updateServer(
      actor: Actor,
      { id, secret, authHeader, userHeader, ...details }: z.output<typeof toolServerUpdateSchema>
    ): Promise<ToolServerView> {
      await db
        .transaction(async (tx) => {
          const { server, entity } = await lockServer(tx, id);
          if (server.kind === "mcp" && details.baseUrls.length > 1)
            throw new AppError("TOOL_SERVER_WRONG_KIND", { field: "baseUrls" });
          const baseUrls = addressesOf(server.kind, details.baseUrls);
          const values = { ...details, baseUrls, ...headersOf(details.authKind, authHeader, userHeader) };
          const secretSealed = nextSecret(server, { ...values, secret });
          if (server.kind === "rest") await requireAddressesKept(tx, id, baseUrls);
          await checkUsers(tx, id, details);
          await tx
            .update(toolServers)
            .set({ ...values, ...(secretSealed !== undefined && { secretSealed }) })
            .where(eq(toolServers.id, id));
          await recordAudit(tx, actor, {
            action: "TOOL_SERVER_UPDATED",
            entity,
            details: { ...values, secretChanged: secretSealed !== undefined }
          });
        })
        .catch(explainViolation);
      return getServer(id);
    },

    /** Its tools go with it. */
    async removeServer(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { server, entity } = await lockServer(tx, id);
        const users = await usersOf(tx, eq(tools.serverId, id));
        if (users.length > 0) throw new AppError("TOOL_SERVER_IN_USE", { detail: namesOf(users) });
        await tx.delete(toolServers).where(eq(toolServers.id, id));
        await recordAudit(tx, actor, {
          action: "TOOL_SERVER_DELETED",
          entity,
          details: { kind: server.kind, baseUrls: server.baseUrls }
        });
      });
    },

    /** Takes over the tools an MCP server lists now. New ones are closed unless the server says they only read. */
    async syncServer(actor: Actor, id: string): Promise<ToolSyncResult> {
      const [server] = await db.select().from(toolServers).where(eq(toolServers.id, id));
      if (!server) throw new AppError("TOOL_SERVER_NOT_FOUND");
      if (server.kind !== "mcp") throw new AppError("TOOL_SERVER_WRONG_KIND");
      const listed = await listMcpTools(accessOf(secrets, server)).catch((error: unknown) => {
        throw error instanceof AppError
          ? error
          : new AppError("TOOL_UNAVAILABLE", { detail: describeToolFailure(error) });
      });
      const definitions = new Map(listed.map((tool) => [tool.name, definitionOf(tool)]));

      return db.transaction(async (tx) => {
        const { entity } = await lockServer(tx, id);
        const saved = await tx.select().from(tools).where(eq(tools.serverId, id)).for("update");
        const known = new Map(saved.map((tool) => [tool.name, tool]));
        const closed: string[] = [];
        let added = 0;
        for (const definition of definitions.values()) {
          const before = known.get(definition.name);
          if (!before) {
            added += 1;
            const access = definition.declaredReadOnly ? "READ" : "WRITE";
            await tx.insert(tools).values({ ...definition, serverId: id, access });
            continue;
          }
          // It was open on the server's word, and the word was taken back
          const closes = before.access === "READ" && before.declaredReadOnly && !definition.declaredReadOnly;
          if (closes) closed.push(definition.title);
          await tx
            .update(tools)
            .set({ ...definition, isMissing: false, ...(closes && { access: "WRITE" as const }) })
            .where(eq(tools.id, before.id));
        }

        const gone = saved.filter(({ name }) => !definitions.has(name));
        const goneIds = gone.map((tool) => tool.id);
        const used = new Set((await usersOf(tx, inArray(tools.id, goneIds))).map(({ toolId }) => toolId));
        // Agents keep theirs: the tool may come back, and its loss should be seen
        await tx
          .update(tools)
          .set({ isMissing: true })
          .where(
            inArray(
              tools.id,
              goneIds.filter((tool) => used.has(tool))
            )
          );
        await tx.delete(tools).where(
          inArray(
            tools.id,
            goneIds.filter((tool) => !used.has(tool))
          )
        );

        const result = { total: definitions.size, added, removed: gone.length, closed };
        await recordAudit(tx, actor, { action: "TOOL_SERVER_SYNCED", entity, details: result });
        return result;
      });
    },

    async listTools(serverId: string): Promise<ToolView[]> {
      const [rows, users] = await Promise.all([
        db.select().from(tools).where(eq(tools.serverId, serverId)).orderBy(asc(tools.title), asc(tools.id)),
        usersOf(db, eq(tools.serverId, serverId))
      ]);
      return rows.map(({ serverId: _, declaredReadOnly: __, createdAt: ___, updatedAt: ____, ...tool }) => ({
        ...tool,
        agents: uniqueAgents(users.filter(({ toolId }) => toolId === tool.id))
      }));
    },

    /** The tools agents may be given, for choosing. */
    options: () =>
      db
        .select({
          id: tools.id,
          title: tools.title,
          description: tools.description,
          serverId: toolServers.id,
          serverName: toolServers.name,
          isExternal: toolServers.isExternal,
          internalOnly: toolServers.internalOnly,
          isActive: toolServers.isActive
        })
        .from(tools)
        .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
        .where(and(eq(tools.access, "READ"), eq(tools.isMissing, false)))
        .orderBy(asc(toolServers.name), asc(tools.title)),

    async createTool(actor: Actor, { serverId, ...values }: z.output<typeof toolCreateSchema>): Promise<void> {
      await db
        .transaction(async (tx) => {
          const { server } = await lockServer(tx, serverId);
          if (server.kind !== "rest") throw new AppError("TOOL_SERVER_WRONG_KIND");
          requireKnownAddress(server, values.request);
          const [tool] = await tx
            .insert(tools)
            .values({ serverId, ...values, inputSchema: inputSchemaOf(values.request) })
            .returning({ id: tools.id });
          if (!tool) throw new Error("The tool was not created");
          await recordAudit(tx, actor, {
            action: "TOOL_CREATED",
            entity: { type: "Tool", id: tool.id, label: values.title },
            details: { server: server.name, ...values }
          });
        })
        .catch(explainViolation);
    },

    async updateTool(actor: Actor, { id, ...values }: z.output<typeof toolUpdateSchema>): Promise<void> {
      await db
        .transaction(async (tx) => {
          // The system first, as everywhere: its addresses must stay as they are until the tool is saved
          const [owner] = await tx
            .select({ server: toolServers })
            .from(toolServers)
            .innerJoin(tools, eq(tools.serverId, toolServers.id))
            .where(eq(tools.id, id))
            .for("share", { of: toolServers });
          if (!owner) throw new AppError("TOOL_NOT_FOUND");
          const { tool, entity } = await lockTool(tx, id);
          // What an MCP server says of its tools is not ours to change
          if (tool.request === null) throw new AppError("TOOL_SERVER_WRONG_KIND");
          requireKnownAddress(owner.server, values.request);
          const users = values.access === "WRITE" ? await usersOf(tx, eq(tools.id, id)) : [];
          if (users.length > 0) throw new AppError("TOOL_IN_USE", { field: "access", detail: namesOf(users) });
          await tx
            .update(tools)
            .set({ ...values, inputSchema: inputSchemaOf(values.request) })
            .where(eq(tools.id, id));
          await recordAudit(tx, actor, { action: "TOOL_UPDATED", entity, details: values });
        })
        .catch(explainViolation);
    },

    /** For the tools of MCP servers: an administrator knows them better than the server does. */
    async setAccess(actor: Actor, { ids, access }: z.output<typeof toolAccessSchema>): Promise<void> {
      await db.transaction(async (tx) => {
        const changed = await tx
          .select()
          .from(tools)
          .where(and(inArray(tools.id, ids), ne(tools.access, access)))
          .orderBy(asc(tools.id))
          .for("update");
        // Of a REST API's tool the request says it: `updateTool`
        if (changed.some(({ request }) => request !== null)) throw new AppError("TOOL_SERVER_WRONG_KIND");
        const changedIds = changed.map(({ id }) => id);
        const users = access === "WRITE" ? await usersOf(tx, inArray(tools.id, changedIds)) : [];
        if (users.length > 0) throw new AppError("TOOL_IN_USE", { detail: namesOf(users) });
        await tx.update(tools).set({ access }).where(inArray(tools.id, changedIds));
        for (const { id, title } of changed)
          await recordAudit(tx, actor, {
            action: "TOOL_UPDATED",
            entity: { type: "Tool", id, label: title },
            details: { access }
          });
      });
    },

    /** Whose data a tool returns: it decides what integrations may get. */
    async setPersonal(actor: Actor, { ids, isPersonal }: z.output<typeof toolPersonalSchema>): Promise<void> {
      await db.transaction(async (tx) => {
        const changed = await tx
          .update(tools)
          .set({ isPersonal })
          .where(and(inArray(tools.id, ids), ne(tools.isPersonal, isPersonal)))
          .returning({ id: tools.id, title: tools.title });
        for (const { id, title } of changed)
          await recordAudit(tx, actor, {
            action: "TOOL_UPDATED",
            entity: { type: "Tool", id, label: title },
            details: { isPersonal }
          });
      });
    },

    async removeTool(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { tool, entity } = await lockTool(tx, id);
        const users = await usersOf(tx, eq(tools.id, id));
        if (users.length > 0) throw new AppError("TOOL_IN_USE", { detail: namesOf(users) });
        await tx.delete(tools).where(eq(tools.id, id));
        await recordAudit(tx, actor, { action: "TOOL_DELETED", entity, details: { name: tool.name } });
      });
    }
  };
}

export type ToolsService = ReturnType<typeof createToolsService>;
