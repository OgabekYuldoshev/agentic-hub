import {
  DEFAULT_ROLE,
  DEFAULT_ROLE_PERMISSIONS,
  isPermission,
  type Page,
  type Permission,
  type roleCreateSchema,
  type roleListSchema,
  type roleUpdateSchema,
  SUPER_ADMIN_ROLE
} from "@agentic-hub/contracts";
import { type Database, type Executor, schema, type Transaction } from "@agentic-hub/db";
import { asc, count, eq, ilike, inArray, or } from "drizzle-orm";
import type { z } from "zod";

import { type Actor, requireHolds } from "../../core/actor.ts";
import { diff, recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import { containsPattern, orderBy } from "../../core/list.ts";

const { roles, rolePermissions, userRoles } = schema;

export interface RoleView {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: Permission[];
  userCount: number;
  createdAt: Date;
}

async function permissionsOf(db: Executor, roleId: string): Promise<Permission[]> {
  const rows = await db
    .select({ code: rolePermissions.permissionCode })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, roleId));
  return rows.flatMap(({ code }) => (isPermission(code) ? code : []));
}

export function createRolesService(db: Database) {
  async function viewsOf(rows: (typeof roles.$inferSelect)[]): Promise<RoleView[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const [granted, holders] = await Promise.all([
      db
        .select()
        .from(rolePermissions)
        .where(inArray(rolePermissions.roleId, ids))
        .orderBy(rolePermissions.permissionCode),
      db
        .select({ roleId: userRoles.roleId, total: count() })
        .from(userRoles)
        .where(inArray(userRoles.roleId, ids))
        .groupBy(userRoles.roleId)
    ]);
    return rows.map(({ updatedAt: _, ...row }) => ({
      ...row,
      permissions: granted.flatMap((grant) =>
        grant.roleId === row.id && isPermission(grant.permissionCode) ? grant.permissionCode : []
      ),
      userCount: holders.find((holder) => holder.roleId === row.id)?.total ?? 0
    }));
  }

  async function get(id: string): Promise<RoleView> {
    const [view] = await viewsOf(await db.select().from(roles).where(eq(roles.id, id)));
    if (!view) throw new AppError("ROLE_NOT_FOUND");
    return view;
  }

  async function lockRole(tx: Transaction, id: string) {
    const [role] = await tx.select().from(roles).where(eq(roles.id, id)).for("update");
    if (!role) throw new AppError("ROLE_NOT_FOUND");
    return { role, entity: { type: "Role" as const, id, label: role.name } };
  }

  return {
    get,

    async list(input: z.output<typeof roleListSchema>): Promise<Page<RoleView>> {
      const pattern = input.search ? containsPattern(input.search) : null;
      const where = pattern ? or(ilike(roles.code, pattern), ilike(roles.name, pattern)) : undefined;
      const [rows, total] = await Promise.all([
        db
          .select()
          .from(roles)
          .where(where)
          .orderBy(...orderBy(input.sort ?? "name,asc", roles, roles.id))
          .limit(input.size)
          .offset((input.page - 1) * input.size),
        db.$count(roles, where)
      ]);
      return { items: await viewsOf(rows), total, page: input.page, size: input.size };
    },

    /** Every role, for selects. */
    options: () => db.select({ id: roles.id, code: roles.code, name: roles.name }).from(roles).orderBy(asc(roles.name)),

    async create(actor: Actor, { permissions, ...details }: z.output<typeof roleCreateSchema>): Promise<RoleView> {
      const codes = [...new Set(permissions)];
      if (codes.length > 0 && !actor.permissions.has("ROLE_ASSIGN_PERMISSIONS")) throw new AppError("ACCESS_DENIED");
      requireHolds(actor, codes);
      const id = await db
        .transaction(async (tx) => {
          const [role] = await tx.insert(roles).values(details).returning({ id: roles.id });
          if (!role) throw new Error("The role was not created");
          if (codes.length > 0) {
            await tx
              .insert(rolePermissions)
              .values(codes.map((permissionCode) => ({ roleId: role.id, permissionCode })));
          }
          await recordAudit(tx, actor, {
            action: "ROLE_CREATED",
            entity: { type: "Role", id: role.id, label: details.name },
            details: { code: details.code, permissions: codes }
          });
          return role.id;
        })
        .catch((error: unknown) => {
          if (violatedConstraint(error) === "roles_code_key") throw new AppError("ROLE_CODE_TAKEN", { field: "code" });
          throw error;
        });
      return get(id);
    },

    async update(actor: Actor, { id, ...changes }: z.output<typeof roleUpdateSchema>): Promise<RoleView> {
      await db.transaction(async (tx) => {
        const { role, entity } = await lockRole(tx, id);
        if (role.isSystem) throw new AppError("SYSTEM_ROLE_PROTECTED");
        await tx.update(roles).set(changes).where(eq(roles.id, id));
        await recordAudit(tx, actor, { action: "ROLE_UPDATED", entity, details: changes });
      });
      return get(id);
    },

    async setPermissions(actor: Actor, id: string, permissions: Permission[]): Promise<RoleView> {
      await db.transaction(async (tx) => {
        const { role, entity } = await lockRole(tx, id);
        if (role.code === SUPER_ADMIN_ROLE) throw new AppError("SUPER_ADMIN_PROTECTED");
        const next = new Set(permissions);
        // The next start would grant them again: refuse rather than undo later
        if (role.code === DEFAULT_ROLE) {
          const missing = DEFAULT_ROLE_PERMISSIONS.filter((code) => !next.has(code));
          if (missing.length > 0) throw new AppError("DEFAULT_ROLE_PERMISSIONS", { detail: missing.join(", ") });
        }
        const before = new Set(await permissionsOf(tx, id));
        const changed = before.symmetricDifference(next);
        if (changed.size === 0) return;
        requireHolds(actor, changed);

        await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, id));
        if (next.size > 0) {
          await tx.insert(rolePermissions).values([...next].map((permissionCode) => ({ roleId: id, permissionCode })));
        }
        await recordAudit(tx, actor, { action: "ROLE_PERMISSIONS_CHANGED", entity, details: diff(before, next) });
      });
      return get(id);
    },

    async remove(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const { role, entity } = await lockRole(tx, id);
        if (role.isSystem) throw new AppError("SYSTEM_ROLE_PROTECTED");
        const holders = await tx.$count(userRoles, eq(userRoles.roleId, id));
        if (holders > 0) throw new AppError("ROLE_IN_USE", { detail: `${holders} ta foydalanuvchi` });
        requireHolds(actor, await permissionsOf(tx, id));
        await tx.delete(roles).where(eq(roles.id, id));
        await recordAudit(tx, actor, { action: "ROLE_DELETED", entity, details: { code: role.code } });
      });
    }
  };
}

export type RolesService = ReturnType<typeof createRolesService>;
