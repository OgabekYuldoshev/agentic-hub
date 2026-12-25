import type { Permission } from "@agentic-hub/contracts";
import { schema } from "@agentic-hub/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { expectError } from "./expect-error.ts";
import { GOOD_KEY, startFakeAiServer } from "./fake-ai-server.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

const PASSWORD = "Password1";
let app: TestApp;
let ai: Awaited<ReturnType<typeof startFakeAiServer>>;
let admin: Awaited<ReturnType<TestApp["browser"]>>;
let local: Awaited<ReturnType<typeof makeModel>>;
let external: Awaited<ReturnType<typeof makeModel>>;
let serial = 0;

beforeAll(async () => {
  [app, ai] = await Promise.all([startApp("agents"), startFakeAiServer()]);
  admin = await app.browser(ADMIN.email, ADMIN.password);
  local = await makeModel(false);
  external = await makeModel(true);
});
afterAll(() => Promise.all([app.stop(), ai.stop()]));

async function makeModel(isExternal: boolean) {
  serial += 1;
  const provider = await admin.trpc.ai.providers.create.mutate({
    name: `Provider ${serial}`,
    kind: "openai-compatible",
    baseUrl: `${ai.origin}/v1`,
    apiKey: GOOD_KEY,
    isExternal,
    isActive: true
  });
  const model = await admin.trpc.ai.models.create.mutate({
    providerId: provider.id,
    purpose: "CHAT",
    modelId: "m",
    name: `Model ${serial}`,
    contextWindow: null,
    supportsTools: false,
    supportsVision: false,
    isActive: true
  });
  return { provider, model };
}

type Details = Parameters<typeof admin.trpc.agents.create.mutate>[0];
type Settings = Omit<Parameters<typeof admin.trpc.agents.configure.mutate>[0], "id">;

function agentInput(input: Partial<Details> = {}): Details {
  serial += 1;
  return { name: `Agent ${serial}`, description: "", status: "ACTIVE", modelId: local.model.id, ...input };
}

const settings = (input: Partial<Settings> = {}): Settings => ({
  instructions: "Be brief",
  internalOnly: true,
  knowledgeBaseIds: [],
  toolIds: [],
  maxOutputTokens: 1024,
  ...input
});

const makeAgent = (input?: Partial<Details>) => admin.trpc.agents.create.mutate(agentInput(input));
const configure = (id: string, input?: Partial<Settings>) =>
  admin.trpc.agents.configure.mutate({ id, ...settings(input) });

/** A signed-in user holding a new role with these permissions. */
async function makePerson(permissions: Permission[] = []) {
  serial += 1;
  const role = await admin.trpc.roles.create.mutate({
    code: `ROLE_${serial}`,
    name: `Role ${serial}`,
    description: "",
    permissions
  });
  const email = `person.${serial}@example.com`;
  await admin.trpc.users.create.mutate({ email, password: PASSWORD, fullName: "Person", roleIds: [role.id] });
  return { role, ...(await app.browser(email, PASSWORD)) };
}

it("creates, lists, updates, configures and deletes an agent", async () => {
  const input = agentInput({ description: "About marriages" });
  const agent = await admin.trpc.agents.create.mutate(input);
  expect(agent).toMatchObject({
    name: input.name,
    version: 0,
    instructions: "",
    internalOnly: true,
    model: { id: local.model.id, isExternal: false, isActive: true }
  });
  expect(await admin.trpc.agents.history.query({ id: agent.id })).toEqual([]);
  await expectError(admin.trpc.agents.history.query({ id: crypto.randomUUID() }), "AGENT_NOT_FOUND");

  const found = await admin.trpc.agents.list.query({ search: "marriages", status: "ACTIVE" });
  expect(found).toMatchObject({ total: 1, items: [{ id: agent.id }] });
  expect(found.items[0]).not.toHaveProperty("instructions");
  expect(await admin.trpc.agents.list.query({ search: "marriages", status: "DRAFT" })).toMatchObject({ total: 0 });

  expect(await configure(agent.id)).toMatchObject({
    version: 1,
    instructions: "Be brief",
    maxOutputTokens: 1024
  });
  // Neither form touches what belongs to the other
  const update = { ...input, id: agent.id, description: "", status: "DISABLED" as const };
  expect(await admin.trpc.agents.update.mutate(update)).toMatchObject({
    description: null,
    status: "DISABLED",
    version: 1,
    instructions: "Be brief"
  });
  expect(await configure(agent.id)).toMatchObject({ name: input.name, status: "DISABLED" });

  await admin.trpc.agents.remove.mutate({ id: agent.id });
  await expectError(admin.trpc.agents.get.query({ id: agent.id }), "AGENT_NOT_FOUND");
  const actions = await app.db
    .select({ action: schema.auditLogs.action })
    .from(schema.auditLogs)
    .where(eq(schema.auditLogs.entityId, agent.id));
  expect(actions.map(({ action }) => action).sort()).toEqual([
    "AGENT_CREATED",
    "AGENT_DELETED",
    "AGENT_UPDATED",
    "AGENT_UPDATED",
    "AGENT_UPDATED"
  ]);
});

it("keeps every text of the instructions, and only when the text changes", async () => {
  const { id } = await makeAgent();
  await configure(id, { instructions: "First" });
  await configure(id, { instructions: "Second" });
  await configure(id, { instructions: "Second", maxOutputTokens: 2048 });
  // Going back is one more version, not a rewrite of the past
  expect(await configure(id, { instructions: "First" })).toMatchObject({ version: 3 });

  const history = await admin.trpc.agents.history.query({ id });
  expect(history.map(({ version, instructions }) => [version, instructions])).toEqual([
    [3, "First"],
    [2, "Second"],
    [1, "First"]
  ]);
  expect(history[0]?.authorLabel).toBe(ADMIN.email);
});

it("never lets an internal agent reach an external model", async () => {
  const inside = await makeAgent();
  const moveOut = agentInput({ modelId: external.model.id });
  await expectError(admin.trpc.agents.update.mutate({ ...moveOut, id: inside.id }), "AGENT_INTERNAL_ONLY");
  await configure(inside.id, { internalOnly: false });
  await admin.trpc.agents.update.mutate({ ...moveOut, id: inside.id });
  await expectError(configure(inside.id, { internalOnly: true }), "AGENT_INTERNAL_ONLY");
  // Choosing an external model for a new agent is a choice made on purpose
  expect(await makeAgent({ modelId: external.model.id })).toMatchObject({ internalOnly: false });

  // From the other side: the provider under an internal agent cannot become external
  const { provider, model } = await makeModel(false);
  const { id } = await makeAgent({ modelId: model.id });
  const moved = { ...provider, baseUrl: provider.baseUrl ?? "", isExternal: true };
  await expectError(admin.trpc.ai.providers.update.mutate(moved), "AI_PROVIDER_USED_INTERNALLY");
  await admin.trpc.agents.remove.mutate({ id });
  expect(await admin.trpc.ai.providers.update.mutate(moved)).toMatchObject({ isExternal: true });
});

it("keeps a model that agents use", async () => {
  const { model } = await makeModel(false);
  const { id, name } = await makeAgent({ modelId: model.id });
  await expect(admin.trpc.ai.models.remove.mutate({ id: model.id })).rejects.toThrow(name);
  await expectError(admin.trpc.ai.models.remove.mutate({ id: model.id }), "AI_MODEL_IN_USE");
  await admin.trpc.agents.remove.mutate({ id });
  await admin.trpc.ai.models.remove.mutate({ id: model.id });
});

it("refuses a taken name and an unknown model", async () => {
  const { name } = await makeAgent();
  await expectError(makeAgent({ name: name.toUpperCase() }), "AGENT_NAME_TAKEN");
  await expectError(makeAgent({ modelId: crypto.randomUUID() }), "AI_MODEL_NOT_FOUND");
});

it("shows whoever may use agents only the ready ones, without the instructions", async () => {
  const { trpc: person } = await makePerson(["AGENT_USE"]);
  const ready = await makeAgent();
  await configure(ready.id);
  const { id: draftId } = await makeAgent({ status: "DRAFT" });
  await configure(draftId);
  const unwritten = await makeAgent();

  const seen = await person.agents.available.query();
  expect(seen).toContainEqual({ id: ready.id, name: ready.name, description: null });
  expect(seen.map(({ id }) => id)).not.toContain(draftId);
  expect(seen.map(({ id }) => id)).not.toContain(unwritten.id);

  // Using agents opens nothing of how they are made, and seeing that does not allow using them
  await expectError(person.agents.get.query({ id: ready.id }), "ACCESS_DENIED");
  const { trpc: reader } = await makePerson(["AGENT_READ"]);
  await expectError(reader.agents.available.query(), "ACCESS_DENIED");
  await expectError(app.anonymous.agents.available.query(), "UNAUTHENTICATED");
});

it("tries an agent that is not saved, by the very rules it will work by", async () => {
  const draft = {
    modelId: local.model.id,
    instructions: "Be brief",
    internalOnly: true,
    knowledgeBaseIds: [],
    toolIds: [],
    maxOutputTokens: 777
  };
  const conversation = { history: [{ prompt: "One", answer: "Two" }], prompt: "Three" };
  let text = "";
  for await (const event of await admin.trpc.agents.try.mutate({ ...draft, ...conversation }))
    if (event.type === "text") text += event.text;
  expect(text).toBe("Assalomu alaykum");
  expect(ai.seen.at(-1)?.body).toMatchObject({
    max_tokens: 777,
    messages: [
      { role: "system", content: "Be brief" },
      { role: "user", content: "One" },
      { role: "assistant", content: "Two" },
      { role: "user", content: "Three" }
    ]
  });

  const asked = ai.seen.length;
  const outside = { ...draft, modelId: external.model.id, prompt: "Secret" };
  await expectError(admin.trpc.agents.try.mutate(outside), "AGENT_INTERNAL_ONLY");
  const { trpc: reader } = await makePerson(["AGENT_READ"]);
  await expectError(reader.agents.try.mutate({ ...draft, prompt: "Hi" }), "ACCESS_DENIED");
  expect(ai.seen).toHaveLength(asked);
});

it("separates reading agents from managing them", async () => {
  const agent = await makeAgent();
  const input = { ...agentInput(), id: agent.id };

  const { trpc: nobody } = await makePerson();
  await expectError(nobody.agents.list.query({}), "ACCESS_DENIED");
  await expectError(nobody.agents.get.query({ id: agent.id }), "ACCESS_DENIED");
  await expectError(nobody.agents.history.query({ id: agent.id }), "ACCESS_DENIED");

  const { trpc: reader } = await makePerson(["AGENT_READ"]);
  expect(await reader.agents.get.query({ id: agent.id })).toMatchObject({ id: agent.id });
  await expectError(reader.agents.create.mutate(agentInput()), "ACCESS_DENIED");
  await expectError(reader.agents.update.mutate(input), "ACCESS_DENIED");
  await expectError(reader.agents.configure.mutate({ id: agent.id, ...settings() }), "ACCESS_DENIED");
  await expectError(reader.agents.remove.mutate({ id: agent.id }), "ACCESS_DENIED");

  // Choosing a model needs no rights over models
  const { trpc: manager } = await makePerson(["AGENT_READ", "AGENT_MANAGE"]);
  expect((await manager.ai.models.list.query()).length).toBeGreaterThan(0);
  expect(await manager.agents.update.mutate(input)).toMatchObject({ name: input.name });
  await expectError(manager.ai.providers.list.query(), "ACCESS_DENIED");
});
