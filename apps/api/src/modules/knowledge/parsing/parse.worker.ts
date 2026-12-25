import { parentPort, workerData } from "node:worker_threads";
import type { KnowledgeFileExtension } from "@agentic-hub/contracts";

import { type Block, type ParsedDocument, UnreadableDocumentError } from "./blocks.ts";
import { type Chunk, chunksOf } from "./chunk.ts";
import { parseCsv } from "./csv.ts";
import { parseDocx } from "./docx.ts";
import { parsePdf } from "./pdf.ts";
import { chunksOfTables, type Table, type TableView, viewOf } from "./table.ts";
import { parseText } from "./text.ts";
import { parseXlsx } from "./xlsx.ts";

export interface ParseTask {
  data: Uint8Array;
  extension: KnowledgeFileExtension;
}

export interface ParseResult extends Omit<ParsedDocument, "blocks"> {
  chunks: Chunk[];
}

/** What a document says, in its own order and form. */
export type DocumentContent = { kind: "text"; blocks: Block[] } | { kind: "tables"; tables: TableView[] };

/** By what is wanted of the file: pieces for the search, or its content to look at. */
export interface ParseResults {
  chunks: ParseResult;
  content: DocumentContent;
}

export type ParseReply<T> = { ok: true; result: T } | { ok: false; unreadable: boolean; message: string };

type Parser<T> = (data: Uint8Array) => T | Promise<T>;
type Outputs = { [K in keyof ParseResults]: Parser<ParseResults[K]> };

const document = (parse: Parser<ParsedDocument>): Outputs => ({
  chunks: async (data) => {
    const { blocks, ...rest } = await parse(data);
    return { ...rest, chunks: chunksOf(blocks) };
  },
  content: async (data) => ({ kind: "text", blocks: (await parse(data)).blocks })
});

const spreadsheet = (parse: Parser<Table[]>): Outputs => ({
  chunks: async (data) => ({ pageCount: null, unreadPages: 0, chunks: chunksOfTables(await parse(data)) }),
  content: async (data) => ({ kind: "tables", tables: (await parse(data)).map(viewOf) })
});

const PARSERS: Record<KnowledgeFileExtension, Outputs> = {
  ".pdf": document(parsePdf),
  ".docx": document(parseDocx),
  ".xlsx": spreadsheet(parseXlsx),
  ".csv": spreadsheet(parseCsv),
  ".txt": document(parseText),
  ".md": document(parseText)
};

async function run({ data, extension, output }: ParseTask & { output: keyof ParseResults }) {
  try {
    return { ok: true, result: await PARSERS[extension][output](data) };
  } catch (error) {
    return {
      ok: false,
      unreadable: error instanceof UnreadableDocumentError,
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

parentPort?.postMessage(await run(workerData));
