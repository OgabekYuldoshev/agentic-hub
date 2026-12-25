import type { ToolAccess, ToolServerKind } from "@agentic-hub/contracts";

import type { ApiOutputs } from "@/shared/api";

export type ToolServer = ApiOutputs["tools"]["servers"]["get"];
export type Tool = ApiOutputs["tools"]["list"][number];

export const TOOL_SERVER_KIND_LABELS: Record<ToolServerKind, string> = {
  mcp: "MCP server",
  rest: "REST API"
};

export const TOOL_ACCESS_LABELS: Record<ToolAccess, string> = {
  READ: "O'qiydi",
  WRITE: "O'zgartiradi"
};
