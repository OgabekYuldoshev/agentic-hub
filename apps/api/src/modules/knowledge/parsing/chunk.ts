import { type Block, UnreadableDocumentError } from "./blocks.ts";

export interface Chunk {
  page: number | null;
  heading: string | null;
  text: string;
}

/** Characters. Big enough for a whole thought, small enough for a few to fit a small local model's context */
const TARGET = 900;
const MAX = 1200;
const OVERLAP = 160;
const HEADING_MAX = 200;
/** A line this short before the first heading is the title of the document */
const TITLE_MAX = 100;
/** About five thousand pages */
export const MAX_CHUNKS = 10_000;

/** Parts of at most `max` characters, cut at spaces. */
export function cutLong(text: string, max: number): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const space = rest.lastIndexOf(" ", max);
    const end = space > max / 2 ? space : max;
    parts.push(rest.slice(0, end));
    rest = rest.slice(end).trim();
  }
  return rest ? [...parts, rest] : parts;
}

/** Sentences of at most MAX characters. */
const sentencesOf = (text: string) =>
  (text.match(/.+?(?:[.!?;](?=\s)|$)\s*/gsu) ?? [text]).flatMap((sentence) => cutLong(sentence, MAX));

/** The end of a piece, repeated at the start of the next one: a thought cut in two is found by either half. */
function tailOf(text: string): string {
  if (text.length <= OVERLAP) return "";
  const tail = text.slice(-OVERLAP);
  return tail.slice(tail.indexOf(" ") + 1);
}

/** Cuts a document into the pieces that are searched. A piece never runs from one section into another. */
export function chunksOf(blocks: Block[]): Chunk[] {
  const chunks: Chunk[] = [];
  let heading: string | null = null;
  let headingPage: number | null = null;
  let text = "";
  let page: number | null = null;
  /** Whether `text` has anything besides the end of the piece before */
  let fresh = false;

  const close = () => {
    if (fresh) chunks.push({ page, heading, text });
    if (chunks.length > MAX_CHUNKS)
      throw new UnreadableDocumentError("Hujjat juda katta, uni qismlarga bo'lib yuklang");
  };
  const add = (part: string, partPage: number | null, separator: string) => {
    if (fresh && text.length + part.length + 1 > (text.length < TARGET ? MAX : TARGET)) {
      close();
      text = tailOf(text);
      fresh = false;
    }
    if (!fresh) page = partPage;
    text = text ? text + (fresh ? separator : " ") + part : part;
    fresh = true;
  };

  for (const block of blocks) {
    if (block.isHeading) {
      if (heading === null && chunks.length === 0 && fresh && text.length <= TITLE_MAX && !/[.\n]/.test(text)) {
        heading = text;
        fresh = false;
      }
      // A chapter directly followed by its first article: both name what comes next
      const parent: string | null = fresh || chunks.at(-1)?.heading === heading ? null : heading;
      close();
      heading = (parent ? `${parent} › ${block.text}` : block.text).slice(0, HEADING_MAX);
      headingPage = block.page;
      text = "";
      fresh = false;
    } else if (block.text.length <= MAX) add(block.text, block.page, "\n");
    else
      for (const [index, sentence] of sentencesOf(block.text).entries()) add(sentence, block.page, index ? " " : "\n");
  }
  close();
  // Nothing but headings, e.g. a table of contents
  if (chunks.length === 0 && heading) chunks.push({ page: headingPage, heading: null, text: heading });
  return chunks;
}
