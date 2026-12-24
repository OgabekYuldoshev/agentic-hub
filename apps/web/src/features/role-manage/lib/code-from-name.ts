import { toLatinSlug } from "@/shared/lib";

const SINGLE_WORD_LETTERS = 3;

/**
 * The initials of the words: "Kadrlar boʻlimi" → "KB". One initial is too short for a code,
 * so a single word gives its first letters: "Buxgalter" → "BUX". A code starts with a letter.
 */
export function codeFromName(name: string): string {
  const words = toLatinSlug(name, "_")
    .replace(/^[^a-z]+/, "")
    .split("_");
  const code =
    words.length > 1 ? words.map((word) => word.charAt(0)).join("") : words.join("").slice(0, SINGLE_WORD_LETTERS);
  return code.toUpperCase().slice(0, 100);
}
