import type { ToolRunResult } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import type { MCPClient } from "@ai-sdk/mcp";
import { dynamicTool, jsonSchema, type ToolSet } from "ai";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { AppError } from "../../core/errors.ts";
import type { SecretBox } from "../../core/secret-box.ts";
import { callMcpTool, connectMcp } from "./mcp.ts";
import { callRestTool } from "./rest.ts";
import { accessOf, describeToolFailure } from "./server-access.ts";

const { tools, toolServers } = schema;

/** Characters of one result a model is given */
const RESULT_MAX = 12_000;
const RESULT_MIN = 2000;
/** Low on purpose, see `grounded-answer.ts`. A result may take a quarter of the context */
const CHARS_PER_TOKEN = 2.5;

interface ToolRow {
  tool: typeof tools.$inferSelect;
  server: typeof toolServers.$inferSelect;
}

/** The tools of one answer. Connections are opened by the first call and live until `close`. */
export interface Toolbox {
  tools: ToolSet;
  /** By the name the model calls it: how people know the tool */
  labels: ReadonlyMap<string, { title: string; serverName: string }>;
  close: () => Promise<void>;
}

/** An integration asks: it may only get what is meant for anybody, or for the user it names. */
export interface ToolCaller {
  userId: string | null;
}

/** Without a key a system cannot know anybody, so its answers are nobody's own. */
const isOpenTo = ({ userId }: ToolCaller, { tool, server }: ToolRow): boolean =>
  !tool.isPersonal || server.authKind === "none" || (server.userHeader !== null && userId !== null);

const inputSchema = z.record(z.string(), z.unknown());

const limitFor = (contextWindow: number | null) =>
  contextWindow === null
    ? RESULT_MAX
    : Math.min(RESULT_MAX, Math.max(RESULT_MIN, Math.round((contextWindow * CHARS_PER_TOKEN) / 4)));

function shorten(text: string, max: number): string {
  if (text.length <= max) return text || "Natija bo'sh";
  return `${text.slice(0, max)}\n[Natija qisqartirildi: ${text.length} belgidan ${max} tasi. So'rovni aniqlashtiring]`;
}

/** Providers allow only these characters, and two systems may give their tools one name. */
function callName(name: string, taken: ReadonlyMap<string, unknown>): string {
  const base = name.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60) || "tool";
  let unique = base;
  for (let count = 2; taken.has(unique); count += 1) unique = `${base}_${count}`;
  return unique;
}

export function createToolRunner(db: Database, secrets: SecretBox) {
  /** Runs tools; one connection to each MCP server serves all the calls. */
  function createSession(caller?: ToolCaller) {
    const clients = new Map<string, Promise<MCPClient>>();

    async function call({ tool, server }: ToolRow, input: unknown, signal: AbortSignal | undefined): Promise<string> {
      // Whoever chose the tool has checked these; nothing is worth trusting that they still hold
      if (tool.access !== "READ") throw new AppError("TOOL_CHANGES_DATA");
      if (!server.isActive) throw new AppError("TOOL_SERVER_DISABLED");
      const values = inputSchema.parse(input ?? {});
      const access = accessOf(secrets, server, caller?.userId);
      if (server.kind === "rest") {
        if (!tool.request) throw new Error("A REST tool has no request");
        return callRestTool(access, tool.request, values, signal);
      }
      const client = clients.get(server.id) ?? connectMcp(access);
      clients.set(server.id, client);
      // The next call may have more luck
      client.catch(() => clients.delete(server.id));
      return callMcpTool(await client, tool.name, values, signal);
    }

    return {
      call,
      async close() {
        const opened = await Promise.allSettled(clients.values());
        await Promise.allSettled(opened.map((client) => client.status === "fulfilled" && client.value.close()));
      }
    };
  }

  const select = (ids: string[]) =>
    db
      .select({ tool: tools, server: toolServers })
      .from(tools)
      .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
      .where(inArray(tools.id, ids))
      .orderBy(asc(toolServers.name), asc(tools.name));

  return {
    /**
     * The usable ones of these tools, for a model. Whoever calls it checks the right to them. Without a caller an
     * administrator is trying the agent.
     */
    async open(ids: string[], contextWindow: number | null, caller?: ToolCaller): Promise<Toolbox> {
      const session = createSession(caller);
      const max = limitFor(contextWindow);
      const labels = new Map<string, { title: string; serverName: string }>();
      const set: ToolSet = {};
      for (const row of await select(ids)) {
        const { tool, server } = row;
        if (tool.access !== "READ" || tool.isMissing || !server.isActive) continue;
        if (caller && !isOpenTo(caller, row)) continue;
        const name = callName(tool.name, labels);
        labels.set(name, { title: tool.title, serverName: server.name });
        set[name] = dynamicTool({
          description: tool.description,
          inputSchema: jsonSchema(tool.inputSchema),
          execute: async (input, { abortSignal }) => {
            try {
              return shorten(await session.call(row, input, abortSignal), max);
            } catch (error) {
              // The model reads it: no addresses, no stack
              throw new Error(describeToolFailure(error));
            }
          }
        });
      }
      return { tools: set, labels, close: session.close };
    },

    /** One call by hand. A failure is an answer too. */
    async run(id: string, input: Record<string, unknown>, signal: AbortSignal | undefined): Promise<ToolRunResult> {
      const [row] = await db
        .select({ tool: tools, server: toolServers })
        .from(tools)
        .innerJoin(toolServers, eq(toolServers.id, tools.serverId))
        .where(and(eq(tools.id, id)));
      if (!row) throw new AppError("TOOL_NOT_FOUND");
      if (row.tool.access !== "READ") throw new AppError("TOOL_CHANGES_DATA");
      if (!row.server.isActive) throw new AppError("TOOL_SERVER_DISABLED");
      const session = createSession();
      const startedAt = performance.now();
      const finish = (ok: boolean, output: string) => ({ ok, output, ms: Math.round(performance.now() - startedAt) });
      try {
        return finish(true, shorten(await session.call(row, input, signal), RESULT_MAX));
      } catch (error) {
        return finish(false, describeToolFailure(error));
      } finally {
        await session.close();
      }
    }
  };
}

export type ToolRunner = ReturnType<typeof createToolRunner>;
