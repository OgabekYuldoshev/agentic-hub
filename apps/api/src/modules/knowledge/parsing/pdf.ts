import { getDocumentProxy } from "unpdf";

import { type Block, clean, isLawHeading, type ParsedDocument, UnreadableDocumentError } from "./blocks.ts";

/** A line starting like this begins a paragraph of its own */
const LIST_ITEM = /^(?:[-–—•▪*]\s|\(?\d{1,3}[.)]\s|\(?\p{L}[.)]\s)/u;

/** Page numbers aside, a header or footer reads the same on every page. */
const shapeOf = (line: string) => line.replace(/\d+/g, "#");

/** A header or footer takes up to so many lines at either end of a page */
const EDGE_LINES = 2;

/** Lines repeated at the edge of most pages would otherwise end up in the middle of sentences. */
function withoutRunningTitles(pages: string[][]): string[][] {
  const isEdge = (index: number, count: number) => index < EDGE_LINES || index >= count - EDGE_LINES;
  const seen = new Map<string, number>();
  for (const lines of pages) {
    const edges = lines.filter((_, index) => isEdge(index, lines.length));
    for (const shape of new Set(edges.map(shapeOf))) seen.set(shape, (seen.get(shape) ?? 0) + 1);
  }
  const isRunning = (line: string) =>
    /^[-–\s]*\d+[-–\s]*$/.test(line) || (pages.length >= 3 && (seen.get(shapeOf(line)) ?? 0) > pages.length / 2);
  return pages.map((lines) => lines.filter((line, index) => !(isEdge(index, lines.length) && isRunning(line))));
}

/** A PDF knows only lines: joins those that are one paragraph. */
function paragraphsOf(lines: string[], page: number): Block[] {
  const blocks: Block[] = [];
  let open = false;
  for (const line of lines) {
    const last = blocks.at(-1);
    if (isLawHeading(line)) {
      blocks.push({ text: line, page, isHeading: true });
      open = false;
    } else if (last && open && !LIST_ITEM.test(line)) {
      last.text =
        /\p{L}-$/u.test(last.text) && /^\p{Ll}/u.test(line) ? last.text.slice(0, -1) + line : `${last.text} ${line}`;
      open = !/[.:;!?]$/.test(line);
    } else {
      blocks.push({ text: line, page, isHeading: false });
      open = !/[.:;!?]$/.test(line);
    }
  }
  return blocks;
}

export async function parsePdf(data: Uint8Array): Promise<ParsedDocument> {
  const pdf = await getDocumentProxy(data).catch((error: unknown) => {
    const locked = error instanceof Error && error.name === "PasswordException";
    throw new UnreadableDocumentError(locked ? "PDF parol bilan himoyalangan" : "PDF fayl buzilgan yoki PDF emas");
  });
  const pages: string[][] = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const { items } = await page.getTextContent();
    const text = items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join("");
    pages.push(text.split("\n").map(clean).filter(Boolean));
    page.cleanup();
  }
  const isUnread = (lines: string[]) => !lines.some((line) => /\p{L}{2}/u.test(line));
  const unreadPages = pages.filter(isUnread).length;
  if (unreadPages === pages.length)
    throw new UnreadableDocumentError(
      "PDF ichida matn yo'q: skaner qilingan rasm bo'lsa kerak. Matnli nusxasini yuklang"
    );
  return {
    blocks: withoutRunningTitles(pages).flatMap((lines, index) => paragraphsOf(lines, index + 1)),
    pageCount: pages.length,
    unreadPages
  };
}
