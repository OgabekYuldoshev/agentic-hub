import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const idSchema = z.uuid();

/** `page` is 1-based. */
export const pageSchema = z.object({
  page: z.number().int().min(1).max(1_000_000).default(1),
  size: z.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE)
});

/** `"createdAt,desc"`, limited to the fields a list can be sorted by. */
export function sortSchema<const F extends readonly [string, ...string[]]>(fields: F) {
  return z.templateLiteral([z.enum(fields), ",", z.enum(["asc", "desc"])]);
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

/** Trims; an empty string becomes `null`. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Ko'pi bilan ${max} ta belgi`)
    .transform((value) => value || null)
    .nullable();
