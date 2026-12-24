import { QdrantClient } from "@qdrant/js-client-rest";

import type { Env } from "./env.ts";

/** Qdrant holds the embeddings of the agents' knowledge. Postgres stays the source of truth for everything else. */
export function createVectorStore(env: Pick<Env, "QDRANT_URL" | "QDRANT_API_KEY">): QdrantClient {
  const url = new URL(env.QDRANT_URL);
  return new QdrantClient({
    url: env.QDRANT_URL,
    // Without a port in the address the client would use 6333, not the one of http or https
    port: Number(url.port) || (url.protocol === "https:" ? 443 : 80),
    apiKey: env.QDRANT_API_KEY,
    checkCompatibility: false
  });
}

/** Fails when Qdrant is unreachable or refuses the key. */
export async function checkVectorStore(vectors: QdrantClient): Promise<void> {
  try {
    await vectors.getCollections();
  } catch (error) {
    throw new Error("Qdrant is unreachable or refused QDRANT_API_KEY", { cause: error });
  }
}
