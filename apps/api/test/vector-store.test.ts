import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";

import { checkVectorStore, createVectorStore } from "../src/core/vector-store.ts";

const QDRANT_URL = process.env.QDRANT_URL ?? "http://localhost:6336";
const vectors = createVectorStore({ QDRANT_URL, QDRANT_API_KEY: "agentic-hub-qdrant-dev-key" });
const collection = `agentic_hub_test_${randomUUID()}`;

beforeAll(async () => {
  await vectors.createCollection(collection, { vectors: { size: 3, distance: "Cosine" } });
  await vectors.createPayloadIndex(collection, {
    field_name: "systemId",
    field_schema: { type: "keyword", is_tenant: true },
    wait: true
  });
});

afterAll(async () => {
  await vectors.deleteCollection(collection);
});

test("the key is required", async () => {
  await expect(checkVectorStore(vectors)).resolves.toBeUndefined();
  const stranger = createVectorStore({ QDRANT_URL, QDRANT_API_KEY: "wrong" });
  await expect(checkVectorStore(stranger)).rejects.toThrow("refused QDRANT_API_KEY");
});

test("a search filtered by system never returns another system's closer match", async () => {
  const own = randomUUID();
  await vectors.upsert(collection, {
    wait: true,
    points: [
      { id: own, vector: [0.5, 0.5, 0], payload: { systemId: "notary" } },
      { id: randomUUID(), vector: [1, 0, 0], payload: { systemId: "registry" } }
    ]
  });
  const { points } = await vectors.query(collection, {
    query: [1, 0, 0],
    filter: { must: [{ key: "systemId", match: { value: "notary" } }] }
  });
  expect(points.map(({ id }) => id)).toEqual([own]);
});
