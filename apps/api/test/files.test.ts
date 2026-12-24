import { afterAll, beforeAll, expect, it } from "vitest";

import { expectError } from "./expect-error.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

let app: TestApp;
let admin: Awaited<ReturnType<TestApp["browser"]>>;

beforeAll(async () => {
  app = await startApp("files");
  admin = await app.browser(ADMIN.email, ADMIN.password);
});
afterAll(() => app.stop());

function form(content: string | Uint8Array<ArrayBuffer>, name: string, type: string) {
  const data = new FormData();
  data.set("file", new File([content], name, { type }));
  return data;
}

async function newUser(name: string) {
  const email = `${name}@example.com`;
  await admin.trpc.users.create.mutate({ email, password: "Password1", fullName: name });
  return app.browser(email, "Password1");
}

it("stores a file, gives it back as a download, and hides it from others", async () => {
  const owner = await newUser("owner");
  const stranger = await newUser("stranger");
  const file = await owner.trpc.files.upload.mutate(form("<script>1</script>", "Буйруқ 'x'.html", "text/html"));

  const download = await owner.request(file.url);
  expect(await download.text()).toBe("<script>1</script>");
  expect(download.headers.get("content-disposition")).toMatch(/^attachment; filename\*=UTF-8''%D0%91/);
  expect(download.headers.get("x-content-type-options")).toBe("nosniff");

  expect((await app.send(file.url)).status).toBe(401);
  expect((await stranger.request(file.url)).status).toBe(404);
  await expectError(stranger.trpc.files.remove.mutate({ id: file.id }), "NOT_FOUND");
  expect((await admin.request(file.url)).status).toBe(200);

  await owner.trpc.files.remove.mutate({ id: file.id });
  expect((await owner.request(file.url)).status).toBe(404);
});

it("refuses an upload posted from another site", async () => {
  const response = await app.send(
    "/api/trpc/files.upload",
    { method: "POST", body: form("x", "x.txt", "text/plain") },
    "",
    "https://evil.example"
  );
  expect(response.status).toBe(403);
});
