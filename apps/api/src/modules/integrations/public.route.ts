import {
  type AiTryEvent,
  answerRequestSchema,
  idSchema,
  type PublicAnswer,
  type PublicEvents,
  type PublicSource
} from "@agentic-hub/contracts";
import { type Context, Hono } from "hono";
import type { Logger } from "pino";
import type { z } from "zod";

import { AppError } from "../../core/errors.ts";
import type { AgentsService } from "../agents/agents.service.ts";
import { eventStream } from "./event-stream.ts";
import type { Gateway, RequestEnd } from "./gateway.ts";
import { openApiDocument } from "./openapi.ts";
import { PublicApiError } from "./public-error.ts";

type PublicEvent = { [E in keyof PublicEvents]: { event: E; data: PublicEvents[E] } }[keyof PublicEvents];

interface Dependencies {
  gateway: Gateway;
  agents: Pick<AgentsService, "answer">;
  logger: Logger;
}

const fieldsOf = (error: z.ZodError) =>
  Object.fromEntries(error.issues.map(({ path, message }) => [path.join(".") || "body", message]));

async function readBody(c: Context) {
  const body = await c.req.json().catch((error: unknown) => {
    // Too large a body is refused while it is read
    if (error instanceof SyntaxError) throw new PublicApiError("INVALID_REQUEST", { fields: { body: "JSON emas" } });
    throw error;
  });
  const result = answerRequestSchema.safeParse(body);
  if (!result.success) throw new PublicApiError("INVALID_REQUEST", { fields: fieldsOf(result.error) });
  return result.data;
}

/** The API of agents for other systems. Its shape is a promise: see `docs` in the web app and `openapi.json`. */
export function createPublicRoutes({ gateway, agents, logger }: Dependencies) {
  /**
   * An answer as public events, recorded however it ends. What went wrong inside is for administrators: the caller
   * only learns that there is no answer.
   */
  async function* answer(
    requestId: string,
    events: () => Promise<AsyncIterable<AiTryEvent>>,
    signal: AbortSignal
  ): AsyncGenerator<PublicEvent, void> {
    const startedAt = performance.now();
    const calls = new Map<string, { title: string; system: string }>();
    let end: Pick<RequestEnd, "status" | "error" | "inputTokens" | "outputTokens"> | null = null;
    const failed = (error: string): PublicEvent => {
      end = { status: "FAILED", error: error.slice(0, 1000) };
      const { code, message } = new PublicApiError("AGENT_UNAVAILABLE");
      return { event: "error", data: { code, message, requestId } };
    };
    try {
      for await (const event of await events()) {
        switch (event.type) {
          case "sources":
            yield { event: "sources", data: { sources: event.sources.map(sourceOf) } };
            break;
          case "tool-call":
            calls.set(event.callId, { title: event.title, system: event.serverName });
            break;
          case "tool-result": {
            const call = calls.get(event.callId);
            if (call) yield { event: "tool", data: { ...call, ok: event.ok } };
            break;
          }
          case "text":
            yield { event: "text", data: { text: event.text } };
            break;
          case "done": {
            const usage = { inputTokens: event.inputTokens, outputTokens: event.outputTokens };
            end = { status: "DONE", ...usage };
            yield { event: "done", data: { requestId, truncated: event.truncated, usage } };
            break;
          }
          case "error":
            yield failed(event.message);
            break;
          default:
            break;
        }
      }
    } catch (error) {
      if (!signal.aborted) {
        if (!(error instanceof AppError)) logger.error({ err: error, requestId }, "An agent failed to answer");
        yield failed(error instanceof AppError ? error.message : "Kutilmagan xatolik");
      }
    } finally {
      const outcome = end ?? { status: "CANCELLED" as const };
      const totalMs = Math.round(performance.now() - startedAt);
      await gateway
        .end(requestId, { ...outcome, toolCalls: calls.size, totalMs })
        .catch((error: unknown) => logger.error({ err: error, requestId }, "The end of a request was not recorded"));
    }
  }

  const app = new Hono();

  app.onError((error, c) => {
    if (error instanceof PublicApiError) {
      if (error.retryAfter !== undefined) c.header("retry-after", String(error.retryAfter));
      if (error.status === 401) c.header("www-authenticate", "Bearer");
      return c.json({ code: error.code, message: error.message, fields: error.fields }, error.status);
    }
    // Everything unforeseen is told by the app itself
    throw error;
  });

  return app
    .get("/openapi.json", (c) => c.json(openApiDocument))
    .get("/agents", async (c) => {
      const caller = await gateway.authenticate(c.req.header("authorization"));
      return c.json({ agents: await gateway.agents(caller) });
    })
    .post("/agents/:id/answers", async (c) => {
      const caller = await gateway.authenticate(c.req.header("authorization"));
      const body = await readBody(c);
      if (body.user && !caller.actsForUsers) throw new PublicApiError("USER_NOT_ALLOWED");
      const agentId = idSchema.safeParse(c.req.param("id"));
      if (!agentId.success) throw new PublicApiError("AGENT_NOT_FOUND");

      const requestId = await gateway.begin(caller, agentId.data);
      c.header("x-request-id", requestId);
      const left = new AbortController();
      const signal = AbortSignal.any([c.req.raw.signal, left.signal]);
      const question = {
        prompt: body.question,
        history: body.history.map((turn) => ({ prompt: turn.question, answer: turn.answer }))
      };
      const events = answer(
        requestId,
        () => agents.answer(agentId.data, question, { userId: body.user?.id ?? null }, signal),
        signal
      );

      if (body.stream) {
        c.header("content-type", "text/event-stream; charset=utf-8");
        c.header("cache-control", "no-cache, no-transform");
        // Otherwise nginx would hand the answer over only when it is whole
        c.header("x-accel-buffering", "no");
        return c.body(eventStream(events, () => left.abort()));
      }

      const whole: PublicAnswer = {
        requestId,
        answer: "",
        truncated: false,
        sources: [],
        tools: [],
        usage: { inputTokens: null, outputTokens: null }
      };
      let failed = false;
      // Read to its end even after a failure: only then is it recorded
      for await (const { event, data } of events) {
        if (event === "text") whole.answer += data.text;
        else if (event === "sources") whole.sources = data.sources;
        else if (event === "tool") whole.tools.push(data);
        else if (event === "done") Object.assign(whole, data);
        else failed = true;
      }
      if (failed) throw new PublicApiError("AGENT_UNAVAILABLE");
      return c.json(whole);
    });
}

const sourceOf = (
  { documentName, page, heading, text }: Extract<AiTryEvent, { type: "sources" }>["sources"][number],
  index: number
): PublicSource => ({ number: index + 1, document: documentName, page, heading, text });
