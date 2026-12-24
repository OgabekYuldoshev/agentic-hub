import mammoth from "mammoth";

import { clean, isLawHeading, type ParsedDocument, UnreadableDocumentError } from "./blocks.ts";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
const textOf = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity, name: string) => ENTITIES[name] ?? entity);

/** Marks a heading while the document is a plain text */
const MARK = "\u0001";

export async function parseDocx(data: Uint8Array): Promise<ParsedDocument> {
  const { value: html } = await mammoth
    .convertToHtml(
      { buffer: Buffer.from(data) },
      // Pictures would come as megabytes of base64
      { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) }
    )
    .catch(() => {
      throw new UnreadableDocumentError("Word fayl buzilgan yoki .docx emas");
    });

  // Mammoth writes plain, well-formed HTML without attributes that matter here
  const lines = html
    .replace(/<tr>([\s\S]*?)<\/tr>/g, (_, row: string) => {
      const cells = row.split(/<\/t[dh]>/).map((cell) => clean(textOf(cell.replace(/<\/p>/g, " "))));
      return `<p>${cells.filter(Boolean).join(" | ").replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`;
    })
    .replace(/<h[1-6]>/g, `\n${MARK}`)
    .replace(/<(?:p|li|ul|ol)>|<\/(?:p|li|h[1-6])>|<br ?\/?>/g, "\n")
    .split("\n");

  const blocks = lines.flatMap((line) => {
    const text = clean(textOf(line));
    return text ? [{ text, page: null, isHeading: line.startsWith(MARK) || isLawHeading(text) }] : [];
  });
  if (blocks.length === 0) throw new UnreadableDocumentError("Hujjatda matn yo'q");
  return { blocks, pageCount: null, unreadPages: 0 };
}
