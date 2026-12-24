import { bigint, index, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { users } from "./auth.ts";
import { createdAt, id } from "./columns.ts";

/** Metadata; the bytes live in SeaweedFS under `storageKey`. */
export const files = pgTable(
  "files",
  {
    id: id(),
    storageKey: text().notNull().unique(),
    name: text().notNull(),
    mimeType: text().notNull(),
    size: bigint({ mode: "number" }).notNull(),
    ownerId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt()
  },
  (t) => [index("files_owner_id_idx").on(t.ownerId)]
);
