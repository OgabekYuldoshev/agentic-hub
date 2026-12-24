import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

export const SYSTEM_KEY = "system-key";

export interface McpToolSetup {
  name: string;
  readOnly?: boolean;
  answer: (number: string) => string;
}

interface SeenCall {
  method: string;
  url: string;
  headers: IncomingMessage["headers"];
  body: string;
}

function mcpServerOf(tools: McpToolSetup[]) {
  const server = new McpServer({ name: "registry", version: "1.0.0" });
  for (const { name, readOnly, answer } of tools)
    server.registerTool(
      name,
      {
        title: `Title of ${name}`,
        description: `Does ${name}`,
        inputSchema: { number: z.string() },
        annotations: readOnly === undefined ? undefined : { readOnlyHint: readOnly }
      },
      ({ number }) => ({ content: [{ type: "text", text: answer(number) }] })
    );
  // Without a single tool the SDK would not answer `tools/list` at all
  server.registerTool("hidden", {}, () => ({ content: [] })).disable();
  return server;
}

/** Two systems of the ministry on one port: an MCP server made with the official SDK at `/mcp`, a REST API at `/api`. */
export async function startFakeSystems() {
  const seen: SeenCall[] = [];
  const mcp: { tools: McpToolSetup[] } = { tools: [] };

  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const url = req.url ?? "";
    seen.push({ method: req.method ?? "", url, headers: req.headers, body });
    const send = (status: number, text: string, type = "application/json") =>
      res.writeHead(status, { "content-type": type }).end(text);

    if (req.headers.authorization !== `Bearer ${SYSTEM_KEY}` && req.headers["x-key"] !== SYSTEM_KEY)
      return send(401, '{"error":"key"}');
    if (url === "/mcp") {
      if (req.method !== "POST") return send(405, "{}");
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      await mcpServerOf(mcp.tools).connect(transport);
      return transport.handleRequest(req, res, JSON.parse(body));
    }
    if (url.startsWith("/api/moved")) return res.writeHead(302, { location: "/api/licenses/1" }).end();
    if (url.startsWith("/api/broken")) return send(500, "database is down");
    if (url.startsWith("/api/file")) return send(200, "%PDF", "application/pdf");
    if (url.startsWith("/api/long")) return send(200, "x".repeat(3_000_000), "text/plain");
    return send(200, JSON.stringify({ method: req.method, url, body }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    seen,
    /** What the MCP server offers */
    mcp,
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  };
}
