import { parentPort, workerData } from "node:worker_threads";
import type { KnowledgeFileExtension } from "@adliya/contracts";

import { type ParsedDocument, UnreadableDocumentError } from "./blocks.ts";
import { type Chunk, chunksOf } from "./chunk.ts";
import { parseDocx } from "./docx.ts";
import { parsePdf } from "./pdf.ts";
import { parseText } from "./text.ts";

export interface ParseTask {
  data: Uint8Array;
  extension: KnowledgeFileExtension;
}

export interface ParseResult extends Omit<ParsedDocument, "blocks"> {
  chunks: Chunk[];
}

export type ParseReply = { ok: true; result: ParseResult } | { ok: false; unreadable: boolean; message: string };

const PARSERS: Record<KnowledgeFileExtension, (data: Uint8Array) => ParsedDocument | Promise<ParsedDocument>> = {
  ".pdf": parsePdf,
  ".docx": parseDocx,
  ".txt": parseText,
  ".md": parseText
};

async function run({ data, extension }: ParseTask): Promise<ParseReply> {
  try {
    const { blocks, ...rest } = await PARSERS[extension](data);
    return { ok: true, result: { ...rest, chunks: chunksOf(blocks) } };
  } catch (error) {
    return {
      ok: false,
      unreadable: error instanceof UnreadableDocumentError,
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

parentPort?.postMessage(await run(workerData as ParseTask));
