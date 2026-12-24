/** A paragraph, a list item, a row of a table or a heading. */
export interface Block {
  text: string;
  /** Null: the file has no pages */
  page: number | null;
  isHeading: boolean;
}

export interface ParsedDocument {
  blocks: Block[];
  pageCount: number | null;
  /** Pages without any text: most likely scanned pictures */
  unreadPages: number;
}

/** The file itself is at fault, so trying again is of no use. The message is for people. */
export class UnreadableDocumentError extends Error {
  override name = "UnreadableDocumentError";
}

const HEADING =
  /^(?:\d+(?:-\d+)?\s*[-–]?\s*(?:modda|модда|bob|боб)(?=\s*(?:\.|$))|[IVXLC]+\s+(?:bob|боб)(?!\p{L})|(?:статья|глава)\s+(?:\d+|[IVXLC]+)(?!\p{L}))/iu;

/** "15-modda. Litsenziya berish", "Статья 15": how laws name their parts, whatever the file format. */
export const isLawHeading = (line: string) => line.length <= 200 && HEADING.test(line);

/** Tidies spaces; drops what Postgres cannot store and marks nobody sees. */
export const clean = (text: string) =>
  text
    .normalize("NFC")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: they are what is removed
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u00ad\u200b-\u200d\ufeff]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .trim();
