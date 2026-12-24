import { type EmbeddingModel, embedMany } from "ai";

import { toSearchText } from "./search-text.ts";

const BATCH = 32;
/** The server may first have to load the model */
const TIMEOUT_MS = 120_000;

export type Embedder = (texts: string[], signal?: AbortSignal) => Promise<number[][]>;

/** Vectors of texts, in their order. Documents and questions must both come through here to be comparable. */
export function createEmbedder(model: EmbeddingModel): Embedder {
  return async (texts, signal) => {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += BATCH) {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const values = texts.slice(start, start + BATCH).map(toSearchText);
      const { embeddings } = await embedMany({
        model,
        values,
        maxRetries: 0,
        abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout
      });
      if (embeddings.length !== values.length) throw new Error("The embedding server skipped some of the texts");
      vectors.push(...embeddings);
    }
    return vectors;
  };
}
