import { parentPort, workerData } from "node:worker_threads";
import type { KnowledgeFileExtension } from "@adliya/contracts";

import { type ParsedDocument, UnreadableDocumentError } from "./blocks.ts";
import { type Chunk, chunksOf } from "./chunk.ts";
import { parseCsv } from "./csv.ts";
import { parseDocx } from "./docx.ts";
import { parsePdf } from "./pdf.ts";
import { chunksOfTables, type Table } from "./table.ts";
import { parseText } from "./text.ts";
import { parseXlsx } from "./xlsx.ts";

export interface ParseTask {
  data: Uint8Array;
  extension: KnowledgeFileExtension;
}

export interface ParseResult extends Omit<ParsedDocument, "blocks"> {
  chunks: Chunk[];
}

export type ParseReply = { ok: true; result: ParseResult } | { ok: false; unreadable: boolean; message: string };

type Parser<T> = (data: Uint8Array) => T | Promise<T>;

const document =
  (parse: Parser<ParsedDocument>): Parser<ParseResult> =>
  async (data) => {
    const { blocks, ...rest } = await parse(data);
    return { ...rest, chunks: chunksOf(blocks) };
  };

const spreadsheet =
  (parse: Parser<Table[]>): Parser<ParseResult> =>
  async (data) => ({ pageCount: null, unreadPages: 0, chunks: chunksOfTables(await parse(data)) });

const PARSERS: Record<KnowledgeFileExtension, Parser<ParseResult>> = {
  ".pdf": document(parsePdf),
  ".docx": document(parseDocx),
  ".xlsx": spreadsheet(parseXlsx),
  ".csv": spreadsheet(parseCsv),
  ".txt": document(parseText),
  ".md": document(parseText)
};

async function run({ data, extension }: ParseTask): Promise<ParseReply> {
  try {
    return { ok: true, result: await PARSERS[extension](data) };
  } catch (error) {
    return {
      ok: false,
      unreadable: error instanceof UnreadableDocumentError,
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

parentPort?.postMessage(await run(workerData as ParseTask));
