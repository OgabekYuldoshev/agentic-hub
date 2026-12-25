import { schema } from "@agentic-hub/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { bootstrapAccess } from "../src/modules/auth/bootstrap.ts";
import { expectError } from "./expect-error.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

let app: TestApp;
beforeAll(async () => {
  app = await startApp("auth");
});
afterAll(() => app.stop());

it("signs the default administrator in with an HttpOnly cookie", async () => {
  const response = await app.signIn(ADMIN.email.toUpperCase(), ADMIN.password);
  expect(response.status).toBe(200);
  const cookie = response.headers.getSetCookie().join();
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Lax/i);

  const me = await (await app.browser(ADMIN.email, ADMIN.password)).trpc.profile.me.query();
  expect(me.roles.map((role) => role.code).sort()).toEqual(["SUPER_ADMIN", "USER"]);
  expect(me.permissions).toContain("ROLE_ASSIGN_PERMISSIONS");
});

it("refuses anonymous calls, foreign origins, sign-up and sign-in by username", async () => {
  await expectError(app.anonymous.profile.me.query(), "UNAUTHENTICATED");
  await expectError(app.anonymous.users.list.query({}), "UNAUTHENTICATED");
  expect((await app.signIn(ADMIN.email, ADMIN.password, "https://evil.example")).status).toBe(403);
  expect((await app.send("/api/auth/sign-up/email", { method: "POST" })).status).toBe(404);
  expect((await app.send("/api/auth/sign-in/username", { method: "POST" })).status).toBe(404);
});

it("answers alike for a wrong password and an unknown email, then blocks", async () => {
  const wrong = await app.signIn("nobody@example.com", "wrong-password");
  const admin = await app.signIn(ADMIN.email, "wrong-password");
  expect([wrong.status, admin.status]).toEqual([401, 401]);
  expect(await wrong.json()).toEqual(await admin.json());

  for (let attempt = 1; attempt < 10; attempt++) await app.signIn("nobody@example.com", "wrong-password");
  expect((await app.signIn("nobody@example.com", "wrong-password")).status).toBe(429);
  expect((await app.signIn(ADMIN.email, ADMIN.password)).status).toBe(200);
});

it("signs out", async () => {
  const browser = await app.browser(ADMIN.email, ADMIN.password);
  expect((await browser.request("/api/auth/sign-out", { method: "POST" })).status).toBe(200);
  await expectError(browser.trpc.profile.me.query(), "UNAUTHENTICATED");
});

it("changes the password, keeps this session and ends the others", async () => {
  const admin = await app.browser(ADMIN.email, ADMIN.password);
  await admin.trpc.users.create.mutate({
    email: "own@example.com",
    password: "Password1",
    fullName: "Own"
  });
  const here = await app.browser("own@example.com", "Password1");
  const elsewhere = await app.browser("own@example.com", "Password1");

  await expectError(
    here.trpc.profile.changePassword.mutate({ currentPassword: "nope", newPassword: "Password2" }),
    "INVALID_CURRENT_PASSWORD"
  );
  await here.trpc.profile.changePassword.mutate({ currentPassword: "Password1", newPassword: "Password2" });
  await here.trpc.profile.me.query();
  await expectError(elsewhere.trpc.profile.me.query(), "UNAUTHENTICATED");
  expect((await app.signIn("own@example.com", "Password1")).status).toBe(401);
  expect((await app.signIn("own@example.com", "Password2")).status).toBe(200);
});

it("starts again without touching the administrator's password", async () => {
  const before = await app.db.select().from(schema.accounts);
  expect(await bootstrapAccess(app.db, { ...app.env, ADMIN_PASSWORD: "Another12345" })).toEqual({
    adminCreated: false
  });
  expect(await app.db.select().from(schema.accounts)).toEqual(before);
  expect(await app.db.$count(schema.roles, eq(schema.roles.isSystem, true))).toBe(2);
});
