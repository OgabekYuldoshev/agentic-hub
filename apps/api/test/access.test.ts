import { PERMISSION_CODES, type Permission } from "@agentic-hub/contracts";
import { schema } from "@agentic-hub/db";
import { afterAll, beforeAll, expect, it } from "vitest";

import { expectError } from "./expect-error.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

const PASSWORD = "Password1";
let app: TestApp;
let admin: Awaited<ReturnType<TestApp["browser"]>>;
let serial = 0;

beforeAll(async () => {
  app = await startApp("access");
  admin = await app.browser(ADMIN.email, ADMIN.password);
});
afterAll(() => app.stop());

function makeRole(permissions: Permission[]) {
  serial += 1;
  return admin.trpc.roles.create.mutate({
    code: `ROLE_${serial}`,
    name: `Role ${serial}`,
    description: "",
    permissions
  });
}

/** A user holding exactly these permissions (besides the default role's). */
async function makeUser(permissions: Permission[] = []) {
  const roleIds = permissions.length > 0 ? [(await makeRole(permissions)).id] : [];
  serial += 1;
  const email = `user.${serial}@example.com`;
  const user = await admin.trpc.users.create.mutate({
    password: PASSWORD,
    fullName: `User ${serial}`,
    email,
    roleIds
  });
  return { user, signIn: () => app.browser(email, PASSWORD) };
}

const roleByCode = async (code: string) => {
  const found = (await admin.trpc.roles.options.query()).find((role) => role.code === code);
  if (!found) throw new Error(`No role ${code}`);
  return found;
};
const adminId = async () => (await admin.trpc.profile.me.query()).id;

it("gives a new user the default role and nothing to administer", async () => {
  const { user, signIn } = await makeUser();
  expect(user.roles.map((role) => role.code)).toEqual(["USER"]);
  const { trpc } = await signIn();
  expect((await trpc.profile.me.query()).permissions).toEqual(["FILE_UPLOAD"]);
  await expectError(trpc.users.list.query({}), "ACCESS_DENIED");
  await expectError(trpc.roles.list.query({}), "ACCESS_DENIED");
});

it("applies a changed role to the next request of a signed-in user", async () => {
  const role = await makeRole([]);
  const { user, signIn } = await makeUser();
  const { trpc } = await signIn();
  await admin.trpc.users.setRoles.mutate({ id: user.id, roleIds: [...user.roles.map(({ id }) => id), role.id] });
  await expectError(trpc.users.list.query({}), "ACCESS_DENIED");
  await admin.trpc.roles.setPermissions.mutate({ id: role.id, permissions: ["USER_READ"] });
  expect((await trpc.users.list.query({})).total).toBeGreaterThan(1);
  await admin.trpc.roles.setPermissions.mutate({ id: role.id, permissions: [] });
  await expectError(trpc.users.list.query({}), "ACCESS_DENIED");
});

it("does not let anybody give, take or reach permissions they do not hold", async () => {
  const strong = await makeRole(["USER_DELETE"]);
  const { user: target } = await makeUser();
  const { user: strongUser } = await makeUser(["USER_DELETE"]);
  const { user: self, signIn } = await makeUser([
    "USER_READ",
    "USER_CREATE",
    "USER_UPDATE",
    "ROLE_READ",
    "ROLE_CREATE",
    "ROLE_ASSIGN_PERMISSIONS",
    "ROLE_USER_MANAGE",
    "ROLE_DELETE"
  ]);
  const { trpc } = await signIn();
  const ownRoleIds = self.roles.map((role) => role.id);

  await expectError(
    trpc.users.setRoles.mutate({ id: self.id, roleIds: [...ownRoleIds, strong.id] }),
    "MISSING_PERMISSIONS"
  );
  await expectError(trpc.users.setRoles.mutate({ id: target.id, roleIds: [strong.id] }), "MISSING_PERMISSIONS");
  await expectError(trpc.roles.setPermissions.mutate({ id: strong.id, permissions: [] }), "MISSING_PERMISSIONS");
  await expectError(trpc.roles.remove.mutate({ id: (await makeRole(["USER_DELETE"])).id }), "MISSING_PERMISSIONS");
  await expectError(
    trpc.roles.create.mutate({ code: "SNEAKY", name: "Sneaky", description: null, permissions: ["USER_DELETE"] }),
    "MISSING_PERMISSIONS"
  );
  await expectError(
    trpc.users.resetPassword.mutate({ id: strongUser.id, password: "Password9" }),
    "MISSING_PERMISSIONS"
  );
  await expectError(trpc.users.setBlocked.mutate({ id: strongUser.id, blocked: true }), "MISSING_PERMISSIONS");
  await expectError(trpc.users.setRoles.mutate({ id: self.id, roleIds: [] }), "SELF_ROLE_REMOVAL");
});

it("keeps super admins out of reach of everybody else", async () => {
  const superAdmin = await roleByCode("SUPER_ADMIN");
  // Every permission there is, without the role itself
  const everything = [...PERMISSION_CODES];
  const { user, signIn } = await makeUser(everything);
  const { trpc } = await signIn();
  const id = await adminId();

  await expectError(trpc.users.setRoles.mutate({ id: user.id, roleIds: [superAdmin.id] }), "ACCESS_DENIED");
  await expectError(trpc.users.resetPassword.mutate({ id, password: "Password9" }), "ACCESS_DENIED");
  await expectError(trpc.users.update.mutate({ id, fullName: "X", email: "x@example.com" }), "ACCESS_DENIED");
  await expectError(trpc.users.remove.mutate({ id }), "ACCESS_DENIED");
  await expectError(trpc.roles.setPermissions.mutate({ id: superAdmin.id, permissions: [] }), "SUPER_ADMIN_PROTECTED");
});

it("protects the first administrator, one's own account and system roles", async () => {
  const id = await adminId();
  const moved = { fullName: "Admin", email: "moved@example.com" };
  await expectError(admin.trpc.users.update.mutate({ id, ...moved }), "BOOTSTRAP_ADMIN_PROTECTED");
  await expectError(admin.trpc.profile.update.mutate(moved), "BOOTSTRAP_ADMIN_PROTECTED");
  await expectError(admin.trpc.users.remove.mutate({ id }), "SELF_LOCKOUT");
  await expectError(admin.trpc.users.resetPassword.mutate({ id, password: "Password9" }), "SELF_PASSWORD_RESET");

  const superAdmin = await roleByCode("SUPER_ADMIN");
  const { user, signIn } = await makeUser();
  await admin.trpc.users.setRoles.mutate({ id: user.id, roleIds: [superAdmin.id] });
  const second = await signIn();
  await expectError(second.trpc.users.setBlocked.mutate({ id, blocked: true }), "BOOTSTRAP_ADMIN_PROTECTED");
  await expectError(second.trpc.users.setRoles.mutate({ id, roleIds: [] }), "BOOTSTRAP_ADMIN_PROTECTED");

  const defaultRole = await roleByCode("USER");
  await expectError(admin.trpc.roles.remove.mutate({ id: defaultRole.id }), "SYSTEM_ROLE_PROTECTED");
  await expectError(
    admin.trpc.roles.update.mutate({ id: defaultRole.id, name: "X", description: null }),
    "SYSTEM_ROLE_PROTECTED"
  );
  await expectError(
    admin.trpc.roles.setPermissions.mutate({ id: defaultRole.id, permissions: [] }),
    "DEFAULT_ROLE_PERMISSIONS"
  );
});

it("needs ROLE_USER_MANAGE to create a user with roles", async () => {
  const role = await makeRole(["USER_CREATE"]);
  const { signIn } = await makeUser(["USER_CREATE"]);
  const { trpc } = await signIn();
  const input = { email: "with.role@example.com", password: PASSWORD, fullName: "With Role" };
  await expectError(trpc.users.create.mutate({ ...input, roleIds: [role.id] }), "ACCESS_DENIED");
  expect((await trpc.users.create.mutate(input)).roles.map(({ code }) => code)).toEqual(["USER"]);
});

it("reports taken names ignoring case, on their fields", async () => {
  const { user } = await makeUser();
  await expectError(
    admin.trpc.users.create.mutate({ password: PASSWORD, fullName: "Copy", email: user.email.toUpperCase() }),
    "EMAIL_TAKEN"
  );
  await expectError(
    admin.trpc.roles.create.mutate({ code: "SUPER_ADMIN", name: "Copy", description: null }),
    "ROLE_CODE_TAKEN"
  );
});

it("blocks at once, and lets back in after unblocking", async () => {
  const { user, signIn } = await makeUser();
  const { trpc } = await signIn();
  await admin.trpc.users.setBlocked.mutate({ id: user.id, blocked: true });
  await expectError(trpc.profile.me.query(), "UNAUTHENTICATED");
  expect((await app.signIn(user.email, PASSWORD)).status).toBe(403);
  await admin.trpc.users.setBlocked.mutate({ id: user.id, blocked: false });
  expect((await app.signIn(user.email, PASSWORD)).status).toBe(200);
});

it("ends sessions on a password reset and on deletion", async () => {
  const { user, signIn } = await makeUser();
  const before = await signIn();
  await admin.trpc.users.resetPassword.mutate({ id: user.id, password: "Password9" });
  await expectError(before.trpc.profile.me.query(), "UNAUTHENTICATED");
  const after = await app.browser(user.email, "Password9");
  await admin.trpc.users.remove.mutate({ id: user.id });
  await expectError(after.trpc.profile.me.query(), "UNAUTHENTICATED");
  await expectError(admin.trpc.users.get.query({ id: user.id }), "NOT_FOUND");
});

it("deletes a role only once nobody holds it", async () => {
  const role = await makeRole(["USER_READ"]);
  const { user } = await makeUser();
  await admin.trpc.users.setRoles.mutate({ id: user.id, roleIds: [role.id] });
  await expectError(admin.trpc.roles.remove.mutate({ id: role.id }), "ROLE_IN_USE");
  await admin.trpc.users.setRoles.mutate({ id: user.id, roleIds: [] });
  await admin.trpc.roles.remove.mutate({ id: role.id });
  await expectError(admin.trpc.roles.get.query({ id: role.id }), "ROLE_NOT_FOUND");
});

it("filters, sorts and pages users, taking wildcards literally", async () => {
  const { user } = await makeUser(["USER_READ"]);
  const role = user.roles.find(({ code }) => code !== "USER");
  const list = admin.trpc.users.list;
  expect((await list.query({ search: user.email })).items.map(({ id }) => id)).toEqual([user.id]);
  expect((await list.query({ search: "%" })).total).toBe(0);
  expect((await list.query({ role: role?.code })).items.map(({ id }) => id)).toEqual([user.id]);
  const pages = await Promise.all([1, 2].map((page) => list.query({ page, size: 2, sort: "email,asc" })));
  const emails = pages.flatMap(({ items }) => items.map(({ email }) => email));
  expect(new Set(emails).size).toBe(4);
});

it("records who changed what", async () => {
  const { user } = await makeUser();
  await admin.trpc.users.setBlocked.mutate({ id: user.id, blocked: true });
  const log = (await app.db.select().from(schema.auditLogs)).filter(({ entityId }) => entityId === user.id);
  expect(log.map(({ action }) => action).sort()).toEqual(["USER_BLOCKED", "USER_CREATED"]);
  expect(log.every(({ actorLabel }) => actorLabel === ADMIN.email)).toBe(true);
});
