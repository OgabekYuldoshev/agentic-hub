import { type CellObject, read, type WorkSheet } from "xlsx-format";

import { UnreadableDocumentError } from "./blocks.ts";
import type { Table } from "./table.ts";

/** Names Excel gives by itself */
const DEFAULT_NAME = /^(?:sheet|лист|varaq|list)\s*\d*$/i;

/** What people see in the cell: "1.5%", not 0.015. */
function textOf(cell: CellObject | undefined): string {
  if (!cell || cell.t === "e" || cell.v === undefined || cell.v === null) return "";
  if (cell.t === "b") return cell.v ? "ha" : "yo'q";
  if (cell.t === "d") {
    const [, year = "", month, day, time] =
      /^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/.exec(new Date(cell.v as string).toISOString()) ?? [];
    // Before that year: a time without a date
    if (Number(year) > 1900) return `${day}.${month}.${year}${time === "00:00" ? "" : ` ${time}`}`;
  }
  return cell.w ?? String(cell.v);
}

function tableOf(name: string, sheet: WorkSheet): Table {
  const rows: string[][] = [];
  // Only the cells there are: the stated range may cover a million empty ones
  for (const [address, cell] of Object.entries(sheet)) {
    const [, letters, digits] = /^([A-Z]+)(\d+)$/.exec(address) ?? [];
    const text = letters && textOf(cell as CellObject);
    if (!letters || !text) continue;
    const column = [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
    const index = Number(digits) - 1;
    rows[index] ??= [];
    const row = rows[index];
    row[column] = text;
  }
  const merges = (sheet["!merges"] ?? []).map(({ s, e }) => ({ top: s.r, left: s.c, bottom: e.r, right: e.c }));
  return {
    name: DEFAULT_NAME.test(name.trim()) ? null : name.trim(),
    rows: Array.from(rows, (row) => Array.from(row ?? [], (cell) => cell ?? "")),
    merges
  };
}

export async function parseXlsx(data: Uint8Array): Promise<Table[]> {
  // An encrypted file is wrapped into the container of the old formats
  if (data[0] === 0xd0 && data[1] === 0xcf)
    throw new UnreadableDocumentError("Excel fayl parol bilan himoyalangan yoki eski .xls formatida");
  const workbook = await read(data, { cellDates: true }).catch((error: unknown) => {
    const tooBig = error instanceof Error && /limit|exceed|too (?:many|large)/i.test(error.message);
    throw new UnreadableDocumentError(
      tooBig ? "Jadval juda katta, uni qismlarga bo'lib yuklang" : "Excel fayl buzilgan yoki .xlsx emas"
    );
  });
  return workbook.SheetNames.flatMap((name, index) => {
    const sheet = workbook.Sheets[name];
    // What its author hid is not for everybody's answers
    return sheet && !workbook.Workbook?.Sheets?.[index]?.Hidden ? [tableOf(name, sheet)] : [];
  });
}
