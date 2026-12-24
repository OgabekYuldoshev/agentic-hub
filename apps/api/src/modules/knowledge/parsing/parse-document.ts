import { existsSync } from "node:fs";
import { Worker } from "node:worker_threads";

import { UnreadableDocumentError } from "./blocks.ts";
import type { DocumentContent, ParseReply, ParseResult, ParseResults, ParseTask } from "./parse.worker.ts";

const TIMEOUT_MS = 180_000;
const MEMORY_MB = 1024;

// The build puts it next to the bundle
const bundled = new URL("./parse.worker.js", import.meta.url);
const workerUrl = existsSync(bundled) ? bundled : new URL("./parse.worker.ts", import.meta.url);

/**
 * Reads a file in a thread of its own: a big PDF does not hold up the API, and a file made to
 * eat all the memory or never end takes down only that thread.
 */
function runWorker<K extends keyof ParseResults>(
  output: K,
  task: ParseTask,
  signal?: AbortSignal
): Promise<ParseResults[K]> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(workerUrl, {
      workerData: { ...task, output },
      resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB },
      // Libraries report oddities of files there
      stdout: true,
      stderr: true
    });
    const tooHeavy = () => new UnreadableDocumentError("Hujjatni o'qib bo'lmadi: u juda katta yoki murakkab");
    const timer = setTimeout(() => finish(() => reject(tooHeavy())), TIMEOUT_MS);
    const abort = () => finish(() => reject(signal?.reason));
    signal?.addEventListener("abort", abort, { once: true });
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      settle();
      void worker.terminate();
    };
    worker.once("message", (reply: ParseReply<ParseResults[K]>) =>
      finish(() => {
        if (reply.ok) resolve(reply.result);
        else reject(reply.unreadable ? new UnreadableDocumentError(reply.message) : new Error(reply.message));
      })
    );
    worker.once("error", (error: Error & { code?: string }) =>
      finish(() => reject(error.code === "ERR_WORKER_OUT_OF_MEMORY" ? tooHeavy() : error))
    );
    worker.once("exit", () => finish(() => reject(new Error("The parser stopped without an answer"))));
  });
}

/** The pieces a document is searched by. */
export const parseDocument = (task: ParseTask, signal?: AbortSignal): Promise<ParseResult> =>
  runWorker("chunks", task, signal);

/** A document to look at. */
export const readContent = (task: ParseTask): Promise<DocumentContent> => runWorker("content", task);
