import { toLatinSlug } from "@/shared/lib";

/**
 * Login proposal from an official full name in "Familiya Ism Otasining ismi" order:
 * "Aliyev Vali Karimovich" → "v.aliyev", "Қодиров Ғани" → "g.qodirov". A single word becomes the login as is.
 */
export function suggestUsername(fullName: string): string {
  const [surname = "", name = ""] = fullName
    .trim()
    .split(/\s+/)
    .map((word) => toLatinSlug(word, ""));
  return (name ? `${name[0]}.${surname}` : surname).slice(0, 50);
}
