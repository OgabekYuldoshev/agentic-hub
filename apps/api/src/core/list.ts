import { asc, desc, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

/** A LIKE pattern matching `text` anywhere, with the wildcards in it taken literally. */
export const containsPattern = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

/** `"name,desc"` → ORDER BY; `id` breaks ties, so pages never overlap. */
export function orderBy<F extends string>(
  sort: `${F},${"asc" | "desc"}`,
  columns: Record<F, PgColumn>,
  id: PgColumn
): SQL[] {
  const [field, direction] = sort.split(",") as [F, "asc" | "desc"];
  return [direction === "asc" ? asc(columns[field]) : desc(columns[field]), asc(id)];
}
