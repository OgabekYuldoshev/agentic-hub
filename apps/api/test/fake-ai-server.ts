import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

export const GOOD_KEY = "good-key";

interface SeenRequest {
  path: string;
  headers: IncomingMessage["headers"];
  body: Record<string, unknown>;
}

const event = (data: unknown, name?: string) =>
  `${name ? `event: ${name}\n` : ""}data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`;

const chunk = (delta: object, finish: string | null = null) =>
  event({ id: "1", object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: finish }] });

/** Calls the wanted tool once, then repeats what it answered. The model `insistent` calls it for as long as it can. */
function toolAnswer(body: Record<string, unknown>, { name, input }: { name: string; input: object }): string[] {
  const last = (body.messages as { role: string; content: unknown }[]).at(-1);
  const answered = last?.role === "tool";
  if (!body.tools || (answered && body.model !== "insistent"))
    return [chunk({ content: `Tool: ${JSON.stringify(last?.content)}` }), chunk({}, "stop"), event("[DONE]")];
  const call = { index: 0, id: `call-${crypto.randomUUID()}`, type: "function" };
  return [
    chunk({ role: "assistant", tool_calls: [{ ...call, function: { name, arguments: JSON.stringify(input) } }] }),
    chunk({}, "tool_calls"),
    event("[DONE]")
  ];
}

function openAiAnswer(): string[] {
  return [
    chunk({ role: "assistant", reasoning_content: "hmm" }),
    chunk({ content: "Assalomu " }),
    chunk({ content: "alaykum" }),
    chunk({}, "stop"),
    event({ id: "1", choices: [], usage: { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 } }),
    event("[DONE]")
  ];
}

function anthropicAnswer(): string[] {
  const named = (data: { type: string } & Record<string, unknown>) => event(data, data.type);
  const message = { id: "m", type: "message", role: "assistant", model: "claude", content: [], stop_reason: null };
  return [
    named({ type: "message_start", message: { ...message, usage: { input_tokens: 9, output_tokens: 0 } } }),
    named({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
    named({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Salom" } }),
    named({ type: "content_block_stop", index: 0 }),
    named({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 3 } }),
    named({ type: "message_stop" })
  ];
}

/** Texts sharing words are close: enough to tell which passage a question is about. */
function wordVector(text: string): number[] {
  const vector = new Array<number>(256).fill(0.001);
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []) {
    let hash = 7;
    for (const char of word) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 256;
    vector[hash] = (vector[hash] ?? 0) + 1;
  }
  return vector;
}

/**
 * Speaks just enough of both protocols. Under `/v1` everything needs `GOOD_KEY`; `/moved/v1` redirects; the model
 * `endless` never finishes its answer.
 */
export async function startFakeAiServer() {
  const seen: SeenRequest[] = [];
  const embeddings = { broken: false };
  const tool: { wanted: { name: string; input: object } | null } = { wanted: null };
  let hungUp: () => void = () => undefined;
  const clientLeft = new Promise<void>((resolve) => {
    hungUp = resolve;
  });

  const server = createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = text ? JSON.parse(text) : {};
    const path = req.url ?? "";
    seen.push({ path, headers: req.headers, body });
    const json = (status: number, value: unknown) =>
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));

    if (path.startsWith("/moved")) return res.writeHead(307, { location: "/v1/models" }).end();
    if (req.headers.authorization !== `Bearer ${GOOD_KEY}` && req.headers["x-api-key"] !== GOOD_KEY)
      return json(401, { type: "error", error: { type: "authentication_error", message: "invalid key" } });
    if (path === "/v1/embeddings") {
      if (embeddings.broken) return json(500, { error: { message: "out of memory" } });
      const data = (body.input as string[]).map((input, index) => ({ index, embedding: wordVector(input) }));
      return json(200, { object: "list", data, usage: { prompt_tokens: 1, total_tokens: 1 } });
    }
    if (path.startsWith("/v1/models")) return json(200, { data: [{ id: "model-b" }, { id: "model-a" }] });

    res.writeHead(200, { "content-type": "text/event-stream" });
    if (body.model === "endless") {
      res.once("close", hungUp);
      return res.write(openAiAnswer()[1]);
    }
    if (tool.wanted) return res.end(toolAnswer(body, tool.wanted).join(""));
    return res.end((path === "/v1/messages" ? anthropicAnswer() : openAiAnswer()).join(""));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    seen,
    /** Set `broken` to make the embeddings fail */
    embeddings,
    /** Set `wanted` to have a tool called */
    tool,
    clientLeft,
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  };
}
