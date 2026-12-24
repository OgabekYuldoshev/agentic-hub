import { createMCPClient, type ListToolsResult, type MCPClient } from "@ai-sdk/mcp";
import { z } from "zod";

import { type ServerAccess, ToolFailure } from "./server-access.ts";

const CONNECT_TIMEOUT_MS = 15_000;
const CALL_TIMEOUT_MS = 60_000;
/** A server decides itself how many pages it has */
const PAGES_MAX = 20;
export const MCP_TOOLS_MAX = 300;

export type McpTool = ListToolsResult["tools"][number];

export function connectMcp({ baseUrl, headers }: ServerAccess): Promise<MCPClient> {
  return createMCPClient({
    // Older servers speak over SSE, and by custom under this path
    transport: { type: /\/sse$/.test(baseUrl) ? "sse" : "http", url: baseUrl, headers, redirect: "error" },
    initializationOptions: { timeout: CONNECT_TIMEOUT_MS },
    // Failures of a call come from the call itself
    onUncaughtError: () => undefined
  });
}

export async function listMcpTools(access: ServerAccess): Promise<McpTool[]> {
  const client = await connectMcp(access);
  try {
    const found: McpTool[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < PAGES_MAX && found.length < MCP_TOOLS_MAX; page += 1) {
      const { tools, nextCursor } = await client.listTools({
        params: cursor === undefined ? undefined : { cursor },
        options: { timeout: CONNECT_TIMEOUT_MS }
      });
      found.push(...tools);
      if (!nextCursor) break;
      cursor = nextCursor;
    }
    return found.slice(0, MCP_TOOLS_MAX);
  } finally {
    await client.close().catch(() => undefined);
  }
}

const resultSchema = z.object({
  content: z.array(z.looseObject({ type: z.string(), text: z.string().optional() })).default([]),
  structuredContent: z.unknown().optional(),
  isError: z.boolean().optional()
});

export async function callMcpTool(
  client: MCPClient,
  name: string,
  input: Record<string, unknown>,
  signal: AbortSignal | undefined
): Promise<string> {
  const result = resultSchema.parse(
    await client.callTool({ name, arguments: input, options: { signal, timeout: CALL_TIMEOUT_MS } })
  );
  const texts = result.content.map(({ type, text }) => text ?? `[${type}]`);
  // By the specification the same data is in the text as well, but not every server follows it
  if (texts.length === 0 && result.structuredContent !== undefined)
    texts.push(JSON.stringify(result.structuredContent));
  const text = texts.join("\n");
  if (result.isError) throw new ToolFailure(text.slice(0, 1000) || "tool xatolik qaytardi");
  return text;
}
