import type { AiTryEvent } from "@agentic-hub/contracts";
import { schema } from "@agentic-hub/db";
import { TRPCClientError } from "@trpc/client";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { createSecretBox } from "../src/core/secret-box.ts";
import { expectError } from "./expect-error.ts";
import { GOOD_KEY, startFakeAiServer } from "./fake-ai-server.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

let app: TestApp;
let ai: Awaited<ReturnType<typeof startFakeAiServer>>;
let admin: Awaited<ReturnType<TestApp["browser"]>>;
let serial = 0;

beforeAll(async () => {
  [app, ai] = await Promise.all([startApp("ai"), startFakeAiServer()]);
  admin = await app.browser(ADMIN.email, ADMIN.password);
});
afterAll(() => Promise.all([app.stop(), ai.stop()]));

type ProviderInput = Parameters<typeof admin.trpc.ai.providers.create.mutate>[0];

function makeProvider(input: Partial<ProviderInput> = {}) {
  serial += 1;
  return admin.trpc.ai.providers.create.mutate({
    name: `Provider ${serial}`,
    kind: "openai-compatible",
    baseUrl: `${ai.origin}/v1/`,
    apiKey: GOOD_KEY,
    isExternal: false,
    isActive: true,
    ...input
  });
}

const modelInput = {
  purpose: "CHAT" as const,
  contextWindow: 8192,
  supportsTools: true,
  supportsVision: false,
  isActive: true
};

function makeModel(providerId: string, modelId = "model-a") {
  serial += 1;
  return admin.trpc.ai.models.create.mutate({ ...modelInput, providerId, modelId, name: `Model ${serial}` });
}

async function ask(id: string): Promise<AiTryEvent[]> {
  const events: AiTryEvent[] = [];
  for await (const event of await admin.trpc.ai.models.try.mutate({ id, prompt: "Salom" })) events.push(event);
  return events;
}

const textOf = (events: AiTryEvent[]) => events.map((event) => (event.type === "text" ? event.text : "")).join("");

it("keeps the API key on the server: sealed in the database, absent from answers and the audit log", async () => {
  const apiKey = "very-secret-key-123";
  const provider = await makeProvider({ apiKey });
  expect(provider).toMatchObject({ hasKey: true, baseUrl: `${ai.origin}/v1`, modelCount: 0 });
  await admin.trpc.ai.providers.update.mutate({ ...provider, baseUrl: provider.baseUrl ?? "", apiKey: `${apiKey}-2` });

  const [row] = await app.db.select().from(schema.aiProviders).where(eq(schema.aiProviders.id, provider.id));
  expect(row?.apiKeySealed).toMatch(/^v1\./);
  const everything = [
    row,
    provider,
    await admin.trpc.ai.providers.list.query(),
    await app.db.select().from(schema.auditLogs)
  ];
  expect(JSON.stringify(everything)).not.toContain(apiKey);
  expect(JSON.stringify(everything.slice(1))).not.toContain(row?.apiKeySealed);
});

it("opens a sealed key only with the same secret and for the same record", () => {
  const box = createSecretBox("a".repeat(32));
  const sealed = box.seal("key", "one");
  expect(box.open(sealed, "one")).toBe("key");
  expect(box.open(sealed, "two")).toBeNull();
  expect(createSecretBox("b".repeat(32)).open(sealed, "one")).toBeNull();
  expect(box.open(`${sealed.slice(0, -2)}AA`, "one")).toBeNull();
  expect(box.open("nonsense", "one")).toBeNull();
});

it("does not send a saved key to another server", async () => {
  const provider = await makeProvider();
  const moved = { ...provider, baseUrl: "http://attacker.example/v1" };
  await expectError(admin.trpc.ai.providers.update.mutate(moved), "AI_KEY_REQUIRED");
  // Another path of the same server, a new key, or no key at all are fine
  await admin.trpc.ai.providers.update.mutate({ ...provider, baseUrl: `${ai.origin}/other/v1` });
  expect(await admin.trpc.ai.providers.update.mutate({ ...moved, apiKey: "" })).toMatchObject({ hasKey: false });

  const redirecting = await makeProvider({ baseUrl: `${ai.origin}/moved/v1` });
  await expectError(admin.trpc.ai.providers.availableModels.query({ id: redirecting.id }), "AI_UNAVAILABLE");
});

it("requires what each kind of provider needs and always counts Claude as external", async () => {
  await expect(makeProvider({ baseUrl: "" })).rejects.toMatchObject({
    data: { fieldErrors: { baseUrl: expect.any(String) } }
  });
  await expect(makeProvider({ kind: "anthropic", apiKey: "" })).rejects.toMatchObject({
    data: { fieldErrors: { apiKey: expect.any(String) } }
  });
  for (const baseUrl of ["file:///etc/passwd", "localhost:11434", "http://user:pass@host/v1", "http://host/v1?key=1"])
    await expect(makeProvider({ baseUrl })).rejects.toBeInstanceOf(TRPCClientError);

  const claude = await makeProvider({ kind: "anthropic", baseUrl: "" });
  expect(claude).toMatchObject({ isExternal: true, baseUrl: null });
  const update = { ...claude, baseUrl: "", isExternal: false };
  expect(await admin.trpc.ai.providers.update.mutate(update)).toMatchObject({ isExternal: true, hasKey: true });
  await expectError(admin.trpc.ai.providers.update.mutate({ ...update, apiKey: "" }), "AI_KEY_REQUIRED");
});

it("lists the models of a provider and explains a refusal", async () => {
  for (const kind of ["openai-compatible", "anthropic"] as const) {
    const { id } = await makeProvider({ kind });
    expect(await admin.trpc.ai.providers.availableModels.query({ id })).toEqual(["model-a", "model-b"]);
    const wrong = await makeProvider({ kind, apiKey: "wrong" });
    await expect(admin.trpc.ai.providers.availableModels.query({ id: wrong.id })).rejects.toThrow(
      "API kalit noto'g'ri"
    );
  }
  const unreachable = await makeProvider({ baseUrl: "http://127.0.0.1:1/v1" });
  await expect(admin.trpc.ai.providers.availableModels.query({ id: unreachable.id })).rejects.toThrow(
    "ulanib bo'lmadi"
  );
});

it("finds the API of a server given without its path", async () => {
  for (const kind of ["openai-compatible", "anthropic"] as const) {
    const { id } = await makeProvider({ kind, baseUrl: ai.origin });
    expect(await admin.trpc.ai.providers.availableModels.query({ id })).toHaveLength(2);
    expect((await ask((await makeModel(id)).id)).at(-1)).toMatchObject({ type: "done" });
  }
});

it("streams an answer from both kinds of provider", async () => {
  const local = await ask((await makeModel((await makeProvider()).id)).id);
  expect(local[0]).toEqual({ type: "thinking" });
  expect(textOf(local)).toBe("Assalomu alaykum");
  expect(local.at(-1)).toMatchObject({ type: "done", truncated: false, inputTokens: 7, outputTokens: 5 });
  expect(ai.seen.at(-1)).toMatchObject({ path: "/v1/chat/completions", body: { model: "model-a", stream: true } });

  const claude = await ask((await makeModel((await makeProvider({ kind: "anthropic" })).id)).id);
  expect(textOf(claude)).toBe("Salom");
  expect(claude.at(-1)).toMatchObject({ type: "done", inputTokens: 9, outputTokens: 3 });
  expect(ai.seen.at(-1)).toMatchObject({ path: "/v1/messages", headers: { "x-api-key": GOOD_KEY } });
});

it("sends the instructions and the conversation so far along with the question", async () => {
  const { id } = await makeModel((await makeProvider()).id);
  const history = [{ prompt: "Ismim Vali", answer: "Salom, Vali" }];
  const input = { id, instructions: "Qisqa javob ber", history, prompt: "Ismim nima?" };
  for await (const _ of await admin.trpc.ai.models.try.mutate(input));
  expect(ai.seen.at(-1)?.body.messages).toEqual([
    { role: "system", content: "Qisqa javob ber" },
    { role: "user", content: "Ismim Vali" },
    { role: "assistant", content: "Salom, Vali" },
    { role: "user", content: "Ismim nima?" }
  ]);
});

it("reports a failure of the provider as the last event", async () => {
  const events = await ask((await makeModel((await makeProvider({ apiKey: "wrong" })).id)).id);
  expect(events).toEqual([{ type: "error", message: expect.stringContaining("API kalit noto'g'ri") }]);
});

it("stops the model when the reader leaves", async () => {
  const model = await makeModel((await makeProvider()).id, "endless");
  const reader = new AbortController();
  const events = await admin.trpc.ai.models.try.mutate({ id: model.id, prompt: "Salom" }, { signal: reader.signal });
  const read = (async () => {
    for await (const event of events) if (event.type === "text") reader.abort();
  })();
  await read.catch(() => undefined);
  await ai.clientLeft;
});

it("refuses a model that is switched off, itself or with its provider", async () => {
  const provider = await makeProvider();
  const model = await makeModel(provider.id);
  await admin.trpc.ai.models.update.mutate({ ...model, isActive: false });
  await expectError(ask(model.id), "AI_MODEL_DISABLED");
  await admin.trpc.ai.models.update.mutate({ ...model, isActive: true });
  await admin.trpc.ai.providers.update.mutate({ ...provider, baseUrl: provider.baseUrl ?? "", isActive: false });
  await expectError(ask(model.id), "AI_MODEL_DISABLED");
});

it("keeps names unique and a provider with models in place", async () => {
  const provider = await makeProvider();
  const model = await makeModel(provider.id);
  await expectError(makeProvider({ name: provider.name.toUpperCase() }), "AI_PROVIDER_NAME_TAKEN");
  const twin = { ...modelInput, providerId: provider.id, modelId: "x", name: model.name.toUpperCase() };
  await expectError(admin.trpc.ai.models.create.mutate(twin), "AI_MODEL_NAME_TAKEN");
  const orphan = { ...twin, name: "Orphan", providerId: crypto.randomUUID() };
  await expectError(admin.trpc.ai.models.create.mutate(orphan), "AI_PROVIDER_NOT_FOUND");

  await expectError(admin.trpc.ai.providers.remove.mutate({ id: provider.id }), "AI_PROVIDER_IN_USE");
  await admin.trpc.ai.models.remove.mutate({ id: model.id });
  await admin.trpc.ai.providers.remove.mutate({ id: provider.id });
  await expectError(admin.trpc.ai.providers.remove.mutate({ id: provider.id }), "AI_PROVIDER_NOT_FOUND");
});

it("lets a reader look but not change, test or connect", async () => {
  const provider = await makeProvider();
  const model = await makeModel(provider.id);
  const role = await admin.trpc.roles.create.mutate({
    code: "AI_READER",
    name: "AI reader",
    description: "",
    permissions: ["AI_MODEL_READ"]
  });
  const person = { password: "Password1", fullName: "Person" };
  await admin.trpc.users.create.mutate({ ...person, email: "ai.reader@example.com", roleIds: [role.id] });
  await admin.trpc.users.create.mutate({ ...person, email: "ai.nobody@example.com", roleIds: [] });

  const { trpc: reader } = await app.browser("ai.reader@example.com", person.password);
  expect((await reader.ai.models.list.query()).some(({ id }) => id === model.id)).toBe(true);
  await expectError(reader.ai.models.try.mutate({ id: model.id, prompt: "Salom" }), "ACCESS_DENIED");
  await expectError(reader.ai.models.update.mutate(model), "ACCESS_DENIED");
  await expectError(reader.ai.models.remove.mutate({ id: model.id }), "ACCESS_DENIED");
  await expectError(reader.ai.providers.remove.mutate({ id: provider.id }), "ACCESS_DENIED");
  await expectError(reader.ai.providers.availableModels.query({ id: provider.id }), "ACCESS_DENIED");

  const { trpc: nobody } = await app.browser("ai.nobody@example.com", person.password);
  await expectError(nobody.ai.models.list.query(), "ACCESS_DENIED");
  await expectError(nobody.ai.providers.list.query(), "ACCESS_DENIED");
  await expectError(app.anonymous.ai.models.list.query(), "UNAUTHENTICATED");
});
