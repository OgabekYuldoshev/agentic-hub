import { sql } from "drizzle-orm";
import { boolean, index, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { users } from "./auth.ts";
import { createdAt, id, updatedAt } from "./columns.ts";

export const roles = pgTable(
  "roles",
  {
    id: id(),
    code: text().notNull(),
    name: text().notNull(),
    description: text(),
    /** System roles cannot be renamed or deleted. Never set from a request. */
    isSystem: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [uniqueIndex("roles_code_key").on(sql`lower(${t.code})`)]
);

/** Filled at startup from `PERMISSIONS` in @agentic-hub/contracts. */
export const permissions = pgTable("permissions", {
  code: text().primaryKey(),
  description: text().notNull()
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid()
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionCode: text()
      .notNull()
      .references(() => permissions.code, { onDelete: "cascade" })
  },
  (t) => [
    primaryKey({ columns: [t.roleId, t.permissionCode] }),
    index("role_permissions_permission_code_idx").on(t.permissionCode)
  ]
);

export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Restrict: deleting a held role would silently strip its permissions from people
    roleId: uuid()
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" })
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleId] }), index("user_roles_role_id_idx").on(t.roleId)]
);
