import type { QdrantClient } from "@qdrant/js-client-rest";

/** Raise it when texts are cut or prepared differently: every document is then processed again */
const FORMAT = 2;
const BATCH = 256;

export interface VectorPoint {
  /** The id of the chunk */
  id: string;
  vector: number[];
  knowledgeBaseId: string;
  documentId: string;
}

interface Scope {
  knowledgeBaseIds: string[];
  /** Further limits it to one document */
  documentId?: string;
}

/** The collection of a model. Vectors of different models cannot be compared, so each model has its own. */
export function collectionName(prefix: string, modelId: string): string {
  // Ollama takes a name without a tag for ":latest"
  const model = modelId
    .toLowerCase()
    .replace(/:latest$/, "")
    .replace(/[^a-z0-9]+/g, "_");
  return `${prefix}_${model}_v${FORMAT}`;
}

/** The vectors of the chunks in Qdrant. It holds no text, only what is needed to find a chunk and to filter by. */
export function createVectorIndex(qdrant: QdrantClient, name: string) {
  let ready = false;

  const exists = async () => (await qdrant.collectionExists(name)).exists;

  async function ensure(size: number): Promise<void> {
    const present = await exists();
    // It is dropped when another model is chosen
    if (ready && present) return;
    if (!present) {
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
    async search(vector: number[], { knowledgeBaseIds, documentId }: Scope, limit: number, minScore: number) {
      if (!(await exists())) return [];
      const { points } = await qdrant.query(name, {
        query: vector,
        filter: {
          must: [
            { key: "knowledgeBaseId", match: { any: knowledgeBaseIds } },
            ...(documentId ? [{ key: "documentId", match: { value: documentId } }] : [])
          ]
        },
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

    async drop(): Promise<void> {
      if (await exists()) await qdrant.deleteCollection(name);
    },

    async removePoints(ids: string[]): Promise<void> {
      if (ids.length > 0 && (await exists())) await qdrant.delete(name, { wait: true, points: ids });
    }
  };
}

export type VectorIndex = ReturnType<typeof createVectorIndex>;
