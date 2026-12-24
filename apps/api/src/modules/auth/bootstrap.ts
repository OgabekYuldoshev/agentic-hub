import {
  DEFAULT_ROLE,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CODES,
  PERMISSIONS,
  SUPER_ADMIN_ROLE
} from "@adliya/contracts";
import { type Database, schema } from "@adliya/db";
import { eq, inArray, sql } from "drizzle-orm";

import type { Env } from "../../core/env.ts";
import { setPassword } from "./credentials.ts";

const BOOTSTRAP_LOCK = 727_002;

const SYSTEM_ROLES = [
  { code: SUPER_ADMIN_ROLE, name: "Bosh administrator", description: "Tizimdagi barcha ruxsatlarga ega" },
  { code: DEFAULT_ROLE, name: "Foydalanuvchi", description: "Har bir yangi foydalanuvchiga beriladigan standart rol" }
];

/**
 * Runs at every start: copies the permission catalogue into the database, keeps the system roles and their permissions
 * in place, and creates the first administrator when there is none. Never deletes anything or resets a password.
 */
export function bootstrapAccess(
  db: Database,
  env: Pick<Env, "ADMIN_USERNAME" | "ADMIN_PASSWORD">
): Promise<{ adminCreated: boolean }> {
  const { permissions, roles, rolePermissions, users, userRoles } = schema;

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${BOOTSTRAP_LOCK})`);

    await tx
      .insert(permissions)
      .values(PERMISSION_CODES.map((code) => ({ code, description: PERMISSIONS[code].label })))
      .onConflictDoUpdate({ target: permissions.code, set: { description: sql`excluded.description` } });

    await tx
      .insert(roles)
      .values(SYSTEM_ROLES.map((role) => ({ ...role, isSystem: true })))
      .onConflictDoNothing();
    const found = await tx
      .select({ id: roles.id, code: roles.code })
      .from(roles)
      .where(
        inArray(
          roles.code,
          SYSTEM_ROLES.map((role) => role.code)
        )
      );
    const roleId = (code: string) => {
      const role = found.find((candidate) => candidate.code === code);
      if (!role) throw new Error(`System role ${code} is missing`);
      return role.id;
    };
    const superAdminId = roleId(SUPER_ADMIN_ROLE);
    const defaultRoleId = roleId(DEFAULT_ROLE);

    await tx
      .insert(rolePermissions)
      .values([
        ...PERMISSION_CODES.map((permissionCode) => ({ roleId: superAdminId, permissionCode })),
        ...DEFAULT_ROLE_PERMISSIONS.map((permissionCode) => ({ roleId: defaultRoleId, permissionCode }))
      ])
      .onConflictDoNothing();

    const existing = await tx.$count(users, eq(users.username, env.ADMIN_USERNAME));
    if (existing > 0) return { adminCreated: false };

    const [admin] = await tx
      .insert(users)
      .values({ username: env.ADMIN_USERNAME, fullName: "Bosh administrator" })
      .returning({ id: users.id });
    if (!admin) throw new Error("The administrator was not created");
    await setPassword(tx, admin.id, env.ADMIN_PASSWORD);
    await tx.insert(userRoles).values([
      { userId: admin.id, roleId: superAdminId },
      { userId: admin.id, roleId: defaultRoleId }
    ]);
    return { adminCreated: true };
  });
}
