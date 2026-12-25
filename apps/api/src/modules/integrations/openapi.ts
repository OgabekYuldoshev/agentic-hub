import { answerRequestSchema, PUBLIC_API_ERRORS, type PublicApiErrorCode } from "@agentic-hub/contracts";
import { z } from "zod";

const nullable = (type: string) => ({ type: [type, "null"] });
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties)
});
const json = (description: string, schema: unknown) => ({ description, content: { "application/json": { schema } } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

const { $schema: _, ...answerRequest } = z.toJSONSchema(answerRequestSchema, { io: "input" });

/** The refusals of one operation: codes of one status are told together. */
function errors(...codes: PublicApiErrorCode[]) {
  const byStatus = Map.groupBy(codes, (code) => PUBLIC_API_ERRORS[code][0]);
  return Object.fromEntries(
    [...byStatus].map(([status, own]) => [
      String(status),
      json(own.map((code) => `\`${code}\`: ${PUBLIC_API_ERRORS[code][1]}`).join("\n\n"), ref("Error"))
    ])
  );
}

/** The public API for tools of other teams: Postman, Swagger UI, generators of clients. */
export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Agentic Hub API",
    version: "1",
    description: "Tashkilot tizimlari uchun AI agentlar. Kalitni platforma administratori beradi."
  },
  servers: [{ url: "/api/v1" }],
  security: [{ key: [] }],
  paths: {
    "/agents": {
      get: {
        operationId: "listAgents",
        summary: "Integratsiya foydalana oladigan agentlar",
        responses: {
          "200": json("Agentlar", object({ agents: { type: "array", items: ref("Agent") } })),
          ...errors("INVALID_KEY", "INTEGRATION_DISABLED", "INTERNAL_ERROR")
        }
      }
    },
    "/agents/{id}/answers": {
      post: {
        operationId: "askAgent",
        summary: "Agentga savol berish",
        description:
          "`stream: true` bo'lsa, javob `text/event-stream` bo'lib keladi: `sources`, `tool`, `text`, oxirida `done` yoki `error`.",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
        requestBody: { required: true, content: { "application/json": { schema: ref("AnswerRequest") } } },
        responses: {
          "200": {
            description: "Javob",
            headers: { "X-Request-Id": { schema: { type: "string", format: "uuid" } } },
            content: {
              "application/json": { schema: ref("Answer") },
              "text/event-stream": { schema: { type: "string" } }
            }
          },
          ...errors(
            "INVALID_REQUEST",
            "INVALID_KEY",
            "INTEGRATION_DISABLED",
            "USER_NOT_ALLOWED",
            "FOREIGN_ORIGIN",
            "AGENT_NOT_FOUND",
            "PAYLOAD_TOO_LARGE",
            "RATE_LIMITED",
            "DAILY_LIMIT_REACHED",
            "INTERNAL_ERROR",
            "AGENT_UNAVAILABLE"
          )
        }
      }
    }
  },
  components: {
    securitySchemes: { key: { type: "http", scheme: "bearer" } },
    schemas: {
      Agent: object({
        id: { type: "string", format: "uuid" },
        name: { type: "string" },
        description: nullable("string")
      }),
      AnswerRequest: answerRequest,
      Answer: object({
        requestId: { type: "string", format: "uuid" },
        answer: { type: "string", description: "Markdown matni" },
        truncated: { type: "boolean", description: "Javob uzunlik chegarasida kesilgan" },
        sources: { type: "array", items: ref("Source") },
        tools: { type: "array", items: ref("ToolCall") },
        usage: object({ inputTokens: nullable("integer"), outputTokens: nullable("integer") })
      }),
      Source: object({
        number: { type: "integer", description: "Javobda [1], [2] deb ko'rsatiladi" },
        document: { type: "string" },
        page: nullable("integer"),
        heading: nullable("string"),
        text: { type: "string" }
      }),
      ToolCall: object({ title: { type: "string" }, system: { type: "string" }, ok: { type: "boolean" } }),
      Error: {
        type: "object",
        properties: {
          code: { type: "string", enum: Object.keys(PUBLIC_API_ERRORS) },
          message: { type: "string" },
          fields: { type: "object", additionalProperties: { type: "string" } }
        },
        required: ["code", "message"]
      }
    }
  }
};
