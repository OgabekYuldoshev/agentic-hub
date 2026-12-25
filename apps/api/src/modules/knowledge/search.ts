import type { KnowledgePassage } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { and, eq, inArray } from "drizzle-orm";

import { AppError } from "../../core/errors.ts";
import { describeFailure } from "../ai/provider-client.ts";
import type { KnowledgeModel } from "./knowledge-model.ts";

const { knowledgeBases, knowledgeChunks, knowledgeDocuments } = schema;

const RESULTS = 6;
/** Some of the vectors may belong to a document that is being processed again */
const CANDIDATES = RESULTS * 3;
/**
 * Only drops what is plainly about something else. Right passages scored from 0.42 up and the best wrong ones up to
 * 0.40 in our trials: too close to tell them apart by a number, so the model judges the rest.
 */
const MIN_SCORE = 0.3;

interface Question {
  prompt: string;
  /** Earlier turns, for questions like "and how much is it?" */
  history?: { prompt: string }[];
  /** Only in this document */
  documentId?: string;
}

export type Search = (ids: string[], question: Question, signal?: AbortSignal) => Promise<KnowledgePassage[]>;

/** The passages closest in meaning to a question, best first. Whoever calls it checks the right to these bases. */
export function createSearch(db: Database, knowledgeModel: Pick<KnowledgeModel, "current">): Search {
  return async (ids, { prompt, history = [], documentId }, signal) => {
    if (ids.length === 0) return [];
    const previous = history.at(-1)?.prompt;
    const queries = previous ? [prompt, `${previous}\n${prompt}`] : [prompt];

    const scores = new Map<string, number>();
    try {
      const { embed, index } = await knowledgeModel.current();
      const vectors = await embed(queries, signal);
      const found = await Promise.all(
        vectors.map((vector) => index.search(vector, { knowledgeBaseIds: ids, documentId }, CANDIDATES, MIN_SCORE))
      );
      for (const { id, score } of found.flat()) scores.set(id, Math.max(score, scores.get(id) ?? 0));
    } catch (error) {
      throw new AppError("KNOWLEDGE_UNAVAILABLE", { detail: describeFailure(error) });
    }
    if (scores.size === 0) return [];

    const rows = await db
      .select({
        id: knowledgeChunks.id,
        documentId: knowledgeDocuments.id,
        documentName: knowledgeDocuments.name,
        knowledgeBaseName: knowledgeBases.name,
        page: knowledgeChunks.page,
        heading: knowledgeChunks.heading,
        text: knowledgeChunks.text
      })
      .from(knowledgeChunks)
      .innerJoin(knowledgeDocuments, eq(knowledgeDocuments.id, knowledgeChunks.documentId))
      .innerJoin(knowledgeBases, eq(knowledgeBases.id, knowledgeDocuments.knowledgeBaseId))
      .where(
        and(
          inArray(knowledgeChunks.id, [...scores.keys()]),
          // Once more, by the source of truth
          inArray(knowledgeBases.id, ids),
          eq(knowledgeDocuments.status, "READY")
        )
      );
    return rows
      .map((row) => ({ ...row, score: scores.get(row.id) ?? 0 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, RESULTS);
  };
}
