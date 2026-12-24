import type { FileStorage } from "../../core/storage.ts";
import type { DocumentContent, ParseTask } from "./parsing/parse.worker.ts";
import { readContent } from "./parsing/parse-document.ts";

/** Whoever turns the pages of a document would otherwise have it read anew for each */
const KEPT = 3;

interface Source {
  id: string;
  storageKey: string;
  extension: ParseTask["extension"];
}

/** Reads stored documents for people. A file never changes, so the last ones are kept. */
export function createContentReader(storage: FileStorage) {
  const kept = new Map<string, Promise<DocumentContent | null>>();

  async function read({ storageKey, extension }: Source): Promise<DocumentContent | null> {
    const body = await storage.get(storageKey);
    if (!body) return null;
    return readContent({ data: new Uint8Array(await new Response(body).arrayBuffer()), extension });
  }

  /** Null: the file is gone. */
  return (source: Source): Promise<DocumentContent | null> => {
    const content = kept.get(source.id) ?? read(source);
    // To the end of the line: the one unused for the longest goes first
    kept.delete(source.id);
    kept.set(source.id, content);
    content.catch(() => kept.delete(source.id));
    for (const id of [...kept.keys()].slice(0, -KEPT)) kept.delete(id);
    return content;
  };
}
