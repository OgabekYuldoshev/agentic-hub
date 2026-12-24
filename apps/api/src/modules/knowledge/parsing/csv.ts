import { parse } from "csv-parse/sync";

import { UnreadableDocumentError } from "./blocks.ts";
import type { Table } from "./table.ts";
import { decodeText } from "./text.ts";

/** Excel writes ";" where the comma is the decimal sign, which is so in our region */
const DELIMITERS = [";", ",", "\t", "|"];

/** The one that is most frequent in the first line, quoted texts aside. */
function delimiterOf(text: string): string {
  const line = (/^.*\S.*$/m.exec(text)?.[0] ?? "").replace(/"[^"]*"/g, "");
  const counts = DELIMITERS.map((delimiter) => line.split(delimiter).length);
  return DELIMITERS[counts.indexOf(Math.max(...counts))] ?? ",";
}

export function parseCsv(data: Uint8Array): Table[] {
  const text = decodeText(data);
  try {
    const rows: string[][] = parse(text, {
      delimiter: delimiterOf(text),
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: false
    });
    return [{ name: null, rows, merges: [] }];
  } catch {
    throw new UnreadableDocumentError("CSV faylni o'qib bo'lmadi: qo'shtirnoqlari buzilgan");
  }
}
