import { clean, UnreadableDocumentError } from "./blocks.ts";
import { type Chunk, cutLong, MAX_CHUNKS } from "./chunk.ts";

/** A rectangle of merged cells, both ends included; rows and columns from 0. */
export interface Merge {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export interface Table {
  /** Null: it has none worth telling (a CSV, "Sheet1") */
  name: string | null;
  /** As people see the cells. A missing one is empty */
  rows: string[][];
  merges: Merge[];
}

/** Characters. Smaller than a piece of a text: every row is a fact of its own, and many together blur each other */
const TARGET = 500;
const MAX_ROW = 1000;
const LABEL_MAX = 100;
const HEADING_MAX = 200;
/** A table starts within the first rows of its sheet, after a title at most */
const HEADER_WITHIN = 15;
const HEADER_ROWS_MAX = 3;

const NUMBER = /^[-+]?[\d\s.,]*\d[\d\s.,]*%?$/;
const isYear = (cell: string) => /^(?:19|20)\d\d$/.test(cell);
const distinct = (row: string[]) => [...new Set(row.filter(Boolean))];

/** Every cell of a merged area gets its value: it belongs to all those rows and columns. */
function fillMerged({ rows, merges }: Table): string[][] {
  const filled = rows.map((row) => row.map(clean));
  for (const { top, left, bottom, right } of merges) {
    const value = filled[top]?.[left];
    if (!value) continue;
    for (const row of filled.slice(top, bottom + 1))
      for (let column = left; column <= right; column += 1) row[column] = value;
  }
  return filled.map((row) => Array.from(row, (cell) => cell ?? ""));
}

/** Where the names of the columns are, or null when the table has none. */
function findHeader(rows: string[][], merges: Merge[]): { start: number; end: number } | null {
  const width = rows.reduce((most, row) => Math.max(most, distinct(row).length), 0);
  if (width < 2) return null;
  const start = rows.slice(0, HEADER_WITHIN).findIndex((row) => distinct(row).length >= Math.max(2, width / 2));
  const row = rows[start];
  // Data from the very first row on: its first row must not become the names
  if (!row || row.some((cell) => NUMBER.test(cell) && !isYear(cell))) return null;
  // Names in two levels: a name that stands over both is merged downwards
  const reach = merges.filter(({ top }) => top === start).map(({ bottom }) => bottom);
  return { start, end: Math.min(Math.max(start, ...reach), start + HEADER_ROWS_MAX - 1) };
}

/** A table to look at: with the names of its columns apart, and without empty rows and columns. */
export interface TableView {
  name: string | null;
  columns: string[];
  rows: { number: number; cells: string[] }[];
}

/** "A", "B" … "AA", as Excel names its columns. */
const letterOf = (index: number): string =>
  (index >= 26 ? letterOf(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + (index % 26));

/** The names of the columns, in one level. */
const namesIn = (rows: string[][], { start, end }: { start: number; end: number }) =>
  (rows[start] ?? []).map((_, column) =>
    distinct(rows.slice(start, end + 1).map((row) => row[column] ?? "")).join(" ")
  );

export function viewOf(table: Table): TableView {
  const filled = fillMerged(table);
  const header = findHeader(filled, table.merges);
  const names = header ? namesIn(filled, header) : [];
  const rows = table.rows
    .map((row, index) => ({ number: index + 1, cells: Array.from(row, (cell) => clean(cell ?? "")) }))
    .filter(({ cells, number }) => {
      const inHeader = header !== null && number > header.start && number <= header.end + 1;
      return !inHeader && cells.some(Boolean);
    });
  const used = new Set(names.flatMap((name, column) => (name ? [column] : [])));
  for (const { cells } of rows) for (const [column, cell] of cells.entries()) if (cell) used.add(column);
  const shown = [...used].sort((a, b) => a - b);
  return {
    name: table.name,
    columns: shown.map((column) => (header ? (names[column] ?? "") : letterOf(column))),
    rows: rows.map(({ number, cells }) => ({ number, cells: shown.map((column) => cells[column] ?? "") }))
  };
}

/** "1 | 2 | 3" under the names, as official tables number their columns. */
const isNumbering = (row: string[]) => row.length > 1 && row.every((cell, index) => cell === String(index + 1));

/**
 * The lines of one row: more than one when it is too long. Its longest cell is then cut, and the others are repeated
 * with every part: the end of an answer means nothing without its question.
 */
function linesOf(row: string[], names: string[]): string[] {
  const cells = row.flatMap((text, column) =>
    text ? [{ label: names[column] ? `${names[column]}: ` : "", text }] : []
  );
  const line = cells.map(({ label, text }) => label + text).join(" | ");
  if (line.length <= MAX_ROW) return [line];
  const longest = cells.reduce((most, cell) => (cell.text.length > most.text.length ? cell : most));
  const room = MAX_ROW - (line.length - longest.text.length);
  // Many long cells: no part could hold the others as well
  if (room < MAX_ROW / 2) return cutLong(line, MAX_ROW);
  return cutLong(longest.text, room).map((part) =>
    cells.map((cell) => cell.label + (cell === longest ? part : cell.text)).join(" | ")
  );
}

/** Every row becomes a line that is understood by itself: "Xizmat: Ijara | Boj: 10%". */
export function chunksOfTables(tables: Table[]): Chunk[] {
  const chunks: Chunk[] = [];

  for (const table of tables) {
    const rows = fillMerged(table);
    const header = findHeader(rows, table.merges);
    const names = header ? namesIn(rows, header) : [];
    const above = header ? rows.slice(0, header.start) : [];
    const title = above.flatMap(distinct).join(". ");
    const context = [table.name, title.length <= LABEL_MAX ? title : null];

    let section: string | null = null;
    let lines: string[] = [];
    let size = 0;
    let from = 0;
    let to = 0;
    const close = () => {
      if (lines.length > 0) {
        const place = from === to ? `${from}-qator` : `${from}–${to}-qatorlar`;
        const path = [...context, section].filter(Boolean).join(" › ").slice(0, HEADING_MAX);
        chunks.push({ page: null, heading: path ? `${path}, ${place}` : place, text: lines.join("\n") });
      }
      if (chunks.length > MAX_CHUNKS)
        throw new UnreadableDocumentError("Jadval juda katta, uni qismlarga bo'lib yuklang");
      lines = [];
      size = 0;
    };
    const add = (line: string, number: number) => {
      if (lines.length > 0 && size + line.length > TARGET) close();
      if (lines.length === 0) from = number;
      to = number;
      lines.push(line);
      size += line.length;
    };

    if (title.length > LABEL_MAX) {
      for (const [index, row] of above.entries())
        for (const part of cutLong(distinct(row).join(" | "), MAX_ROW)) add(part, index + 1);
      close();
    }
    for (const [index, row] of rows.entries()) {
      if (header && index <= header.end) continue;
      const values = distinct(row);
      if (!values[0] || isNumbering(row)) continue;
      // One value over the whole width names the rows below it
      const isSection = table.merges.some(({ top, left, right }) => top === index && left === 0 && right > 0);
      if (header && isSection && values.length === 1 && values[0].length <= LABEL_MAX) {
        close();
        section = values[0];
        continue;
      }
      for (const line of linesOf(row, names)) add(line, index + 1);
    }
    close();
  }
  if (chunks.length === 0) throw new UnreadableDocumentError("Jadvalda ma'lumot yo'q");
  return chunks;
}
