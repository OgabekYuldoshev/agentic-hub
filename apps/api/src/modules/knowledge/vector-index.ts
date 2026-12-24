import type { QdrantClient } from "@qdrant/js-client-rest";

import type { Env } from "../../core/env.ts";

/** Raise it when texts are cut or prepared differently: every document is then processed again */
const FORMAT = 1;
const BATCH = 256;

export interface VectorPoint {
  /** The id of the chunk */
  id: string;
  vector: number[];
  knowledgeBaseId: string;
  documentId: string;
}

/** The vectors of the chunks in Qdrant. It holds no text, only what is needed to find a chunk and to filter by. */
export function createVectorIndex(qdrant: QdrantClient, env: Pick<Env, "KNOWLEDGE_COLLECTION" | "EMBEDDINGS_MODEL">) {
  // Vectors of different models cannot be compared, so each has a collection of its own
  const model = env.EMBEDDINGS_MODEL.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const name = `${env.KNOWLEDGE_COLLECTION}_${model}_v${FORMAT}`;
  let ready = false;

  const exists = async () => (await qdrant.collectionExists(name)).exists;

  async function ensure(size: number): Promise<void> {
    if (ready) return;
    if (!(await exists())) {
      await qdrant.createCollection(name, { vectors: { size, distance: "Cosine" } }).catch(async (error: unknown) => {
        // Another instance was faster
        if (!(await exists())) throw error;
      });
    }
    // Repeating these changes nothing
    await qdrant.createPayloadIndex(name, {
      field_name: "knowledgeBaseId",
      field_schema: { type: "keyword", is_tenant: true },
      wait: true
    });
    await qdrant.createPayloadIndex(name, { field_name: "documentId", field_schema: "keyword", wait: true });
    ready = true;
  }

  return {
    name,
    exists,

    async add(points: VectorPoint[]): Promise<void> {
      if (!points[0]) return;
      await ensure(points[0].vector.length);
      for (let start = 0; start < points.length; start += BATCH)
        await qdrant.upsert(name, {
          wait: true,
          points: points
            .slice(start, start + BATCH)
            .map(({ id, vector, ...payload }) => ({ id, vector, payload: { ...payload } }))
        });
    },

    /** The closest chunks of these bases, and of no other. */
    async search(vector: number[], knowledgeBaseIds: string[], limit: number, minScore: number) {
      if (!(await exists())) return [];
      const { points } = await qdrant.query(name, {
        query: vector,
        filter: { must: [{ key: "knowledgeBaseId", match: { any: knowledgeBaseIds } }] },
        limit,
        score_threshold: minScore
      });
      return points.map(({ id, score }) => ({ id: String(id), score }));
    },

    async removeDocument(documentId: string): Promise<void> {
      if (!(await exists())) return;
      await qdrant.delete(name, {
        wait: true,
        filter: { must: [{ key: "documentId", match: { value: documentId } }] }
      });
    },

    async removePoints(ids: string[]): Promise<void> {
      if (ids.length > 0 && (await exists())) await qdrant.delete(name, { wait: true, points: ids });
    }
  };
}

export type VectorIndex = ReturnType<typeof createVectorIndex>;
