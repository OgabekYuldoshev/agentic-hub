import {
  DEFAULT_ROLE,
  isPermission,
  type Page,
  type Permission,
  SUPER_ADMIN_ROLE,
  type UserStatus,
  type userCreateSchema,
  type userListSchema,
  type userUpdateSchema
} from "@agentic-hub/contracts";
import { type Database, type Executor, schema, type Transaction } from "@agentic-hub/db";
import { and, count, eq, exists, ilike, inArray, ne, or, sql } from "drizzle-orm";
import type { z } from "zod";

import { type Actor, requireHolds } from "../../core/actor.ts";
import { diff, recordAudit } from "../../core/audit.ts";
import { AppError, violatedConstraint } from "../../core/errors.ts";
import { containsPattern, orderBy } from "../../core/list.ts";
import { revokeSessions, setPassword } from "../auth/credentials.ts";

const { users, roles, userRoles, rolePermissions } = schema;

export interface UserView {
  id: string;
  fullName: string;
  email: string;
  status: UserStatus;
  roles: { id: string; code: string; name: string }[];
  createdAt: Date;
}

interface HeldRole {
  id: string;
  code: string;
  permissions: Permission[];
}

/** Rights over other people's accounts: whoever holds one is not blocked or deleted by somebody without it. */
const ACCOUNT_RIGHTS: ReadonlySet<Permission> = new Set<Permission>([
  "USER_CREATE",
  "USER_UPDATE",
  "USER_DELETE",
  "ROLE_CREATE",
  "ROLE_UPDATE",
  "ROLE_DELETE",
  "ROLE_ASSIGN_PERMISSIONS",
  "ROLE_USER_MANAGE"
]);

const isSuperAdmin = (held: HeldRole[]) => held.some((role) => role.code === SUPER_ADMIN_ROLE);
const permissionsOf = (held: HeldRole[]) => held.flatMap((role) => role.permissions);

/** A unique index is the final word on taken names: two requests at once cannot both pass it. */
export function rethrowUserConflict(error: unknown): never {
  const constraint = violatedConstraint(error);
  if (constraint === "users_email_key") throw new AppError("EMAIL_TAKEN", { field: "email" });
  throw error;
}

async function withPermissions(db: Executor, found: { id: string; code: string }[]): Promise<HeldRole[]> {
  if (found.length === 0) return [];
  const rows = await db
    .select()
    .from(rolePermissions)
    .where(
      inArray(
        rolePermissions.roleId,
        found.map((role) => role.id)
      )
    );
  return found.map((role) => ({
    ...role,
    permissions: rows.flatMap((row) =>
      row.roleId === role.id && isPermission(row.permissionCode) ? row.permissionCode : []
    )
  }));
}

export function createUsersService(db: Database, options: { bootstrapAdmin: string }) {
  async function viewsOf(rows: (typeof users.$inferSelect)[]): Promise<UserView[]> {
    if (rows.length === 0) return [];
    const held = await db
      .select({ userId: userRoles.userId, id: roles.id, code: roles.code, name: roles.name })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(
        inArray(
          userRoles.userId,
          rows.map((row) => row.id)
        )
      )
      .orderBy(roles.name);
    return rows.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      status: row.status,
      createdAt: row.createdAt,
      roles: held.filter((role) => role.userId === row.id).map(({ id, code, name }) => ({ id, code, name }))
    }));
  }

  async function get(id: string): Promise<UserView> {
    const [view] = await viewsOf(await db.select().from(users).where(eq(users.id, id)));
    if (!view) throw new AppError("NOT_FOUND");
    return view;
  }

  /** Locks the user, so checks made on their roles still hold when the change is written. */
  async function lockTarget(tx: Transaction, actor: Actor, id: string) {
    const [user] = await tx.select().from(users).where(eq(users.id, id)).for("update");
    if (!user) throw new AppError("NOT_FOUND");
    const found = await tx
      .select({ id: roles.id, code: roles.code })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, id));
    const held = await withPermissions(tx, found);
    // Only a super admin touches a super admin
    if (isSuperAdmin(held) && !actor.isSuperAdmin) throw new AppError("ACCESS_DENIED");
    return { user, held, entity: { type: "User" as const, id, label: user.email } };
  }

  async function resolveRoles(tx: Transaction, ids: string[]): Promise<HeldRole[]> {
    const wanted = [...new Set(ids)];
    if (wanted.length === 0) return [];
    // Shared lock: a role's permissions do not grow between the check below and the grant
    const found = await tx
      .select({ id: roles.id, code: roles.code })
      .from(roles)
      .where(inArray(roles.id, wanted))
      .orderBy(roles.id)
      .for("share");
    if (found.length !== wanted.length) throw new AppError("ROLE_NOT_FOUND", { field: "roleIds" });
    return withPermissions(tx, found);
  }

  function requireCanChange(actor: Actor, changed: HeldRole[]) {
    // Holding every permission is not enough to make a super admin
    if (isSuperAdmin(changed) && !actor.isSuperAdmin) throw new AppError("ACCESS_DENIED");
    requireHolds(actor, permissionsOf(changed));
  }

  function rejectBootstrapAdmin(email: string) {
    if (email === options.bootstrapAdmin) throw new AppError("BOOTSTRAP_ADMIN_PROTECTED");
  }

  /** The next start looks the first administrator up by email: under another one it would create a second. */
  function requireMayChangeEmail(from: string, to: string) {
    if (from === options.bootstrapAdmin && to !== from) {
      throw new AppError("BOOTSTRAP_ADMIN_PROTECTED", { field: "email" });
    }
  }

  function requireMayLockOut(actor: Actor, target: { user: { id: string; email: string }; held: HeldRole[] }) {
    if (target.user.id === actor.id) throw new AppError("SELF_LOCKOUT");
    requireHolds(
      actor,
      permissionsOf(target.held).filter((code) => ACCOUNT_RIGHTS.has(code))
    );
    rejectBootstrapAdmin(target.user.email);
  }

  return {
    get,
    requireMayChangeEmail,

    async list(input: z.output<typeof userListSchema>): Promise<Page<UserView>> {
      const pattern = input.search ? containsPattern(input.search) : null;
      const where = and(
        pattern ? or(ilike(users.fullName, pattern), ilike(users.email, pattern)) : undefined,
        input.status ? eq(users.status, input.status) : undefined,
        input.role
          ? exists(
              db
                .select({ one: sql`1` })
                .from(userRoles)
                .innerJoin(roles, eq(roles.id, userRoles.roleId))
                .where(and(eq(userRoles.userId, users.id), eq(roles.code, input.role)))
            )
          : undefined
      );
      const [rows, total] = await Promise.all([
        db
          .select()
          .from(users)
          .where(where)
          .orderBy(...orderBy(input.sort ?? "createdAt,desc", users, users.id))
          .limit(input.size)
          .offset((input.page - 1) * input.size),
        db.$count(users, where)
      ]);
      return { items: await viewsOf(rows), total, page: input.page, size: input.size };
    },

    async create(actor: Actor, input: z.output<typeof userCreateSchema>): Promise<UserView> {
      const id = await db
        .transaction(async (tx) => {
          if (input.roleIds.length > 0 && !actor.permissions.has("ROLE_USER_MANAGE"))
            throw new AppError("ACCESS_DENIED");
          const granted = await resolveRoles(tx, input.roleIds);
          requireCanChange(actor, granted);
          const [defaultRole] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.code, DEFAULT_ROLE));
          if (!defaultRole) throw new Error("The default role is missing");

          const [user] = await tx
            .insert(users)
            .values({ fullName: input.fullName, email: input.email })
            .returning({ id: users.id });
          if (!user) throw new Error("The user was not created");
          await setPassword(tx, user.id, input.password);
          const roleIds = new Set([defaultRole.id, ...granted.map((role) => role.id)]);
          await tx.insert(userRoles).values([...roleIds].map((roleId) => ({ userId: user.id, roleId })));
          await recordAudit(tx, actor, {
            action: "USER_CREATED",
            entity: { type: "User", id: user.id, label: input.email },
            details: { roles: [DEFAULT_ROLE, ...granted.map((role) => role.code)] }
          });
          return user.id;
        })
        .catch(rethrowUserConflict);
      return get(id);
    },

    async update(actor: Actor, { id, ...changes }: z.output<typeof userUpdateSchema>): Promise<UserView> {
      await db
        .transaction(async (tx) => {
          const { user, entity } = await lockTarget(tx, actor, id);
          requireMayChangeEmail(user.email, changes.email);
          await tx.update(users).set(changes).where(eq(users.id, id));
          await recordAudit(tx, actor, { action: "USER_UPDATED", entity, details: changes });
        })
        .catch(rethrowUserConflict);
      return get(id);
    },

    async setRoles(actor: Actor, id: string, roleIds: string[]): Promise<UserView> {
      await db.transaction(async (tx) => {
        const { user, held, entity } = await lockTarget(tx, actor, id);
        const next = await resolveRoles(tx, roleIds);
        const removed = held.filter((role) => !next.some(({ id: nextId }) => nextId === role.id));
        const added = next.filter((role) => !held.some(({ id: heldId }) => heldId === role.id));
        if (removed.length === 0 && added.length === 0) return;

        requireCanChange(actor, [...removed, ...added]);
        if (id === actor.id && removed.length > 0) throw new AppError("SELF_ROLE_REMOVAL");
        if (isSuperAdmin(removed)) {
          rejectBootstrapAdmin(user.email);
          await requireAnotherSuperAdmin(tx, id);
        }

        if (removed.length > 0) {
          await tx.delete(userRoles).where(
            and(
              eq(userRoles.userId, id),
              inArray(
                userRoles.roleId,
                removed.map((role) => role.id)
              )
            )
          );
        }
        if (added.length > 0) await tx.insert(userRoles).values(added.map((role) => ({ userId: id, roleId: role.id })));
        await recordAudit(tx, actor, {
          action: "USER_ROLES_CHANGED",
          entity,
          details: diff(
            held.map((role) => role.code),
            next.map((role) => role.code)
          )
        });
      });
      return get(id);
    },

    async setBlocked(actor: Actor, id: string, blocked: boolean): Promise<void> {
      await db.transaction(async (tx) => {
        const target = await lockTarget(tx, actor, id);
        if (blocked) requireMayLockOut(actor, target);
        await tx
          .update(users)
          .set({ status: blocked ? "BLOCKED" : "ACTIVE" })
          .where(eq(users.id, id));
        if (blocked) await revokeSessions(tx, id);
        await recordAudit(tx, actor, { action: blocked ? "USER_BLOCKED" : "USER_UNBLOCKED", entity: target.entity });
      });
    },

    async resetPassword(actor: Actor, id: string, password: string): Promise<void> {
      if (id === actor.id) throw new AppError("SELF_PASSWORD_RESET");
      await db.transaction(async (tx) => {
        const { held, entity } = await lockTarget(tx, actor, id);
        // Taking over the account means acting with its rights: the caller must already hold all of them
        requireHolds(actor, permissionsOf(held));
        await setPassword(tx, id, password);
        await revokeSessions(tx, id);
        await recordAudit(tx, actor, { action: "PASSWORD_RESET", entity });
      });
    },

    async remove(actor: Actor, id: string): Promise<void> {
      await db.transaction(async (tx) => {
        const target = await lockTarget(tx, actor, id);
        requireMayLockOut(actor, target);
        await tx.delete(users).where(eq(users.id, id));
        await recordAudit(tx, actor, { action: "USER_DELETED", entity: target.entity });
      });
    }
  };
}

/** Locks the role first: two administrators demoting each other at once must not leave nobody. */
async function requireAnotherSuperAdmin(tx: Transaction, exceptUserId: string) {
  const [role] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.code, SUPER_ADMIN_ROLE)).for("update");
  if (!role) throw new Error("The super admin role is missing");
  const [others] = await tx
    .select({ total: count() })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(userRoles.roleId, role.id), eq(users.status, "ACTIVE"), ne(users.id, exceptUserId)));
  if (!others?.total) throw new AppError("LAST_SUPER_ADMIN");
}

export type UsersService = ReturnType<typeof createUsersService>;
