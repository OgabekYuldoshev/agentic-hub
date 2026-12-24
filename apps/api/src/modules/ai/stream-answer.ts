import type { AiTryEvent, conversationSchema } from "@adliya/contracts";
import { type LanguageModel, streamText } from "ai";
import type { z } from "zod";

import { describeFailure } from "./provider-client.ts";

/** A local server may first have to load the model into memory */
const TIMEOUT_MS = 180_000;

export interface Question extends z.output<typeof conversationSchema> {
  /** Empty means "no instructions" */
  instructions: string;
  maxOutputTokens: number;
}

/** One answer of a model as events for the client: a failure is the last of them, never an exception. */
export async function* streamAnswer(
  model: LanguageModel,
  { instructions, history, prompt, maxOutputTokens }: Question,
  signal: AbortSignal | undefined
): AsyncGenerator<AiTryEvent, void> {
  const startedAt = performance.now();
  const elapsed = () => Math.round(performance.now() - startedAt);
  let firstTextMs: number | null = null;
  let thinking = false;

  const result = streamText({
    model,
    instructions: instructions || undefined,
    messages: [
      ...history.flatMap((turn) => [
        { role: "user" as const, content: turn.prompt },
        { role: "assistant" as const, content: turn.answer }
      ]),
      { role: "user", content: prompt }
    ],
    maxOutputTokens,
    // The administrator wants to see the first failure, not wait for repeats of it
    maxRetries: 0,
    timeout: TIMEOUT_MS,
    abortSignal: signal,
    // Failures arrive as parts of the stream below; the default handler would also print them
    onError: () => undefined
  });

  for await (const part of result.stream) {
    switch (part.type) {
      case "reasoning-delta":
        if (!thinking) yield { type: "thinking" };
        thinking = true;
        break;
      case "text-delta":
        firstTextMs ??= elapsed();
        yield { type: "text", text: part.text };
        break;
      case "finish":
        yield {
          type: "done",
          truncated: part.finishReason === "length",
          inputTokens: part.totalUsage.inputTokens ?? null,
          outputTokens: part.totalUsage.outputTokens ?? null,
          firstTextMs,
          totalMs: elapsed()
        };
        break;
      case "error":
        yield { type: "error", message: `AI server bilan ishlab bo'lmadi: ${describeFailure(part.error)}` };
        return;
      case "abort":
        // Stopped by the reader: nobody is left to tell. Otherwise it was the time limit
        if (!signal?.aborted) yield { type: "error", message: "Model belgilangan vaqtda javob bermadi" };
        return;
      default:
        break;
    }
  }
}
