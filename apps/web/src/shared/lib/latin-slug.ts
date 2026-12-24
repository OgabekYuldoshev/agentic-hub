import slugify from "@sindresorhus/slugify";

/**
 * Where the official Uzbek Latin alphabet differs from the library's Russian romanization
 * (х→kh, ж→zh, щ→sch) or where it has no mapping at all (ў, қ, ғ, ҳ).
 */
const UZBEK_LATIN: [string, string][] = [
  ["ў", "o"],
  ["қ", "q"],
  ["ғ", "g"],
  ["ҳ", "h"],
  ["х", "x"],
  ["ж", "j"],
  ["щ", "sh"]
];

/** ASCII and typographic apostrophes and the Uzbek modifier letters (ʻ ʼ). */
const APOSTROPHES = /['`ʻʼ‘’]/g;

/**
 * Uzbek (Latin or Cyrillic) or any other text → lowercase ASCII words joined by `separator`;
 * oʻ/gʻ marks, apostrophes and other punctuation are dropped. "Kadrlar boʻlimi" → "kadrlar-bolimi".
 */
export function toLatinSlug(text: string, separator = "-"): string {
  // Apostrophes are part of Uzbek letters (oʻ, gʻ) and of the tutuq belgisi (maʼno), never word breaks:
  // dropped first, otherwise the library turns "bo'limi" into "bo-limi"
  const withoutApostrophes = text.toLowerCase().replace(APOSTROPHES, "");
  return slugify(withoutApostrophes, { separator, customReplacements: UZBEK_LATIN });
}
