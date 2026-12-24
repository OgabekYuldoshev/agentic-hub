import { toLatinSlug } from "@/shared/lib";

/** "Kadrlar boʻlimi" → "KADRLAR_BOLIMI". A code starts with a letter. */
export function codeFromName(name: string): string {
  return toLatinSlug(name, "_")
    .replace(/^[^a-z]+/, "")
    .toUpperCase()
    .slice(0, 100);
}
