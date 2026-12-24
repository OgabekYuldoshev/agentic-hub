import { isPermission, SUPER_ADMIN_ROLE } from "@adliya/contracts";
import { type Database, schema } from "@adliya/db";
import { and, eq } from "drizzle-orm";

import type { Actor } from "../../core/actor.ts";

/**
 * Not cached on purpose: a blocked user, a revoked session and a changed role take effect on the very next request.
 * `null` when the user is gone or blocked.
 */
export async function loadActor(db: Database, session: { userId: string; sessionId: string }): Promise<Actor | null> {
  const { users, userRoles, roles, rolePermissions } = schema;
  const rows = await db
    .select({
      username: users.username,
      fullName: users.fullName,
      role: roles.code,
      permission: rolePermissions.permissionCode
    })
    .from(users)
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .leftJoin(roles, eq(roles.id, userRoles.roleId))
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .where(and(eq(users.id, session.userId), eq(users.status, "ACTIVE")));

  const [first] = rows;
  if (!first) return null;
  const roleCodes = [...new Set(rows.flatMap((row) => row.role ?? []))].sort();
  return {
    id: session.userId,
    sessionId: session.sessionId,
    username: first.username,
    fullName: first.fullName,
    roles: roleCodes,
    // Codes left in the database by a removed module grant nothing
    permissions: new Set(rows.flatMap(({ permission }) => (permission && isPermission(permission) ? permission : []))),
    isSuperAdmin: roleCodes.includes(SUPER_ADMIN_ROLE)
  };
}
