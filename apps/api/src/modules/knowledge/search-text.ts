const LATIN: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "j",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "x",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "'",
  ы: "i",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  ў: "o'",
  қ: "q",
  ғ: "g'",
  ҳ: "h"
};

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** Letters only one of the languages has decide; words help with a short text that has none. */
function isUzbekCyrillic(text: string): boolean {
  const uzbek =
    count(text, /[ўқғҳ]/gi) +
    count(text, /(?<!\p{L})(?:учун|билан|нима|қандай|керак|мумкин|ва|бу|неча|ким|қаерда)(?!\p{L})/giu);
  const russian =
    count(text, /[ыщ]/gi) + count(text, /(?<!\p{L})(?:и|в|на|что|как|для|или|не|по|при|какие|можно)(?!\p{L})/giu);
  return uzbek > russian;
}

const toLatin = (text: string) =>
  text
    // "е" sounds "ye" at the start of a word and after a vowel
    .replace(/(?<=^|[^\p{L}]|[аеёиоуўэюяъь])е/giu, (letter) => (letter === "е" ? "ye" : "Ye"))
    .replace(/[а-яёўқғҳ]/giu, (letter) => {
      const lower = letter.toLowerCase();
      const latin = LATIN[lower] ?? letter;
      return letter === lower ? latin : latin.charAt(0).toUpperCase() + latin.slice(1);
    });

/** Documents and keyboards write the apostrophe of oʻ and gʻ in different ways. */
const unifyApostrophes = (text: string) => text.normalize("NFC").replace(/[ʻʼ‘’`´]/g, "'");

/** Whether a text has these very letters, in any case. */
export function matcherOf(search: string): (text: string) => boolean {
  const fold = (text: string) => unifyApostrophes(text).toLowerCase();
  const wanted = fold(search);
  return (text) => fold(text).includes(wanted);
}

/**
 * A text as the embedding model gets it; people see the original. bge-m3 knows Uzbek in Latin letters far better: with
 * questions in Cyrillic left as they were, one right passage in five was not among the first three. Russian stays.
 */
export function toSearchText(text: string): string {
  const unified = unifyApostrophes(text);
  return isUzbekCyrillic(unified) ? toLatin(unified) : unified;
}
