import { clean, isLawHeading, type ParsedDocument, UnreadableDocumentError } from "./blocks.ts";

/** The text of a file in any of the encodings our files come in. */
export function decodeText(data: Uint8Array): string {
  if (data[0] !== 0xff && data.subarray(0, 4096).includes(0)) throw new UnreadableDocumentError("Bu matn fayli emas");
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data);
  try {
    // A mark at the start (BOM) is dropped by the decoder
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    // Old Windows files in Cyrillic
    return new TextDecoder("windows-1251").decode(data);
  }
}

export function parseText(data: Uint8Array): ParsedDocument {
  const blocks = decodeText(data)
    .split(/\r?\n/)
    .flatMap((line) => {
      const markdown = /^#{1,6}\s+(.*)$/.exec(line);
      const text = clean(markdown?.[1] ?? line);
      return text ? [{ text, page: null, isHeading: markdown !== null || isLawHeading(text) }] : [];
    });
  if (blocks.length === 0) throw new UnreadableDocumentError("Hujjatda matn yo'q");
  return { blocks, pageCount: null, unreadPages: 0 };
}
