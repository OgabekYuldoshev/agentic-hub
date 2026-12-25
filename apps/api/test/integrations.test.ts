import type { Permission, PublicAnswer } from "@agentic-hub/contracts";
import { schema } from "@agentic-hub/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

import type { openApiDocument } from "../src/modules/integrations/openapi.ts";
import { expectError } from "./expect-error.ts";
import { GOOD_KEY, startFakeAiServer } from "./fake-ai-server.ts";
import { SYSTEM_KEY, startFakeSystems } from "./fake-systems.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

let app: TestApp;
let ai: Awaited<ReturnType<typeof startFakeAiServer>>;
let systems: Awaited<ReturnType<typeof startFakeSystems>>;
let admin: Awaited<ReturnType<TestApp["browser"]>>;
let providerId: string;
let modelId: string;
let serial = 0;

beforeAll(async () => {
  [app, ai, systems] = await Promise.all([startApp("integrations"), startFakeAiServer(), startFakeSystems()]);
  admin = await app.browser(ADMIN.email, ADMIN.password);
  const provider = await admin.trpc.ai.providers.create.mutate({
    name: "Provider",
    kind: "openai-compatible",
    baseUrl: `${ai.origin}/v1`,
    apiKey: GOOD_KEY,
    isExternal: false,
    isActive: true
  });
  providerId = provider.id;
  modelId = await makeModel("m");
});
afterAll(() => Promise.all([app.stop(), ai.stop(), systems.stop()]));
beforeEach(() => {
  ai.tool.wanted = null;
  ai.seen.length = 0;
  systems.seen.length = 0;
});

async function makeModel(model: string) {
  serial += 1;
  const { id } = await admin.trpc.ai.models.create.mutate({
    providerId,
    purpose: "CHAT",
    modelId: model,
    name: `Model ${serial}`,
    contextWindow: null,
    supportsTools: true,
    supportsVision: false,
    isActive: true
  });
  return id;
}

async function makeAgent(input: { modelId?: string; toolIds?: string[] } = {}) {
  serial += 1;
  const agent = await admin.trpc.agents.create.mutate({
    name: `Agent ${serial}`,
    description: "Answers",
    status: "ACTIVE",
    modelId: input.modelId ?? modelId
  });
  await admin.trpc.agents.configure.mutate({
    id: agent.id,
    instructions: "Be brief",
    internalOnly: true,
    knowledgeBaseIds: [],
    toolIds: input.toolIds ?? [],
    maxOutputTokens: 500
  });
  return agent;
}

type Details = Parameters<typeof admin.trpc.integrations.create.mutate>[0];

async function makeIntegration(agentIds: string[], input: Partial<Details> = {}) {
  serial += 1;
  const details: Details = {
    name: `Portal ${serial}`,
    description: "",
    isActive: true,
    requestsPerMinute: 100,
    tokensPerDay: null,
    actsForUsers: false,
    ...input
  };
  const { id } = await admin.trpc.integrations.create.mutate(details);
  await admin.trpc.integrations.setAgents.mutate({ id, agentIds });
  const { key } = await admin.trpc.integrations.createKey.mutate({ integrationId: id, name: "Test", days: null });
  const change = (values: Partial<Details>) => admin.trpc.integrations.update.mutate({ id, ...details, ...values });
  return { id, key, change };
}

const agentsOf = (key?: string) =>
  app.send("/api/v1/agents", { headers: key ? { authorization: `Bearer ${key}` } : {} });

const ask = (key: string, agentId: string, body: unknown = { question: "Salom" }, init: RequestInit = {}) =>
  app.send(`/api/v1/agents/${agentId}/answers`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init
  });

async function expectRefusal(response: Response | Promise<Response>, status: number, code: string) {
  const answer = await response;
  const body = (await answer.json()) as { code: string; message: string; fields?: Record<string, string> };
  expect({ status: answer.status, code: body.code }).toEqual({ status, code });
  expect(body.message).toEqual(expect.any(String));
  return { body, headers: answer.headers };
}

const requestsOf = async (id: string) =>
  (await admin.trpc.integrations.requests.query({ id, page: 1, size: 20 })).items;

function eventsOf(text: string) {
  return text
    .split("\n\n")
    .filter((block) => block.startsWith("event: "))
    .map((block) => {
      const [event = "", data = ""] = block.split("\n");
      return { event: event.slice(7), data: JSON.parse(data.slice(6)) };
    });
}

async function makePerson(permissions: Permission[]) {
  serial += 1;
  const role = await admin.trpc.roles.create.mutate({
    code: `ROLE_${serial}`,
    name: `Role ${serial}`,
    description: "",
    permissions
  });
  const email = `person.${serial}@example.com`;
  await admin.trpc.users.create.mutate({ email, password: "Password1", fullName: "Person", roleIds: [role.id] });
  return app.browser(email, "Password1");
}

it("shows a key once, keeps only its hash, and stops it at once", async () => {
  const agent = await makeAgent();
  const { id, key } = await makeIntegration([agent.id]);
  expect(key).toMatch(/^ahub_[\w-]{43}$/);
  const view = await admin.trpc.integrations.get.query({ id });
  expect(view.keys).toMatchObject([{ prefix: key.slice(0, 11), lastUsedAt: null }]);
  const stored = [
    await app.db.select().from(schema.integrationKeys),
    await app.db.select().from(schema.auditLogs),
    view,
    await admin.trpc.integrations.list.query()
  ];
  expect(JSON.stringify(stored)).not.toContain(key);

  const answer = await agentsOf(key);
  expect(answer.status).toBe(200);
  expect(await answer.json()).toEqual({ agents: [{ id: agent.id, name: agent.name, description: "Answers" }] });
  const used = await admin.trpc.integrations.get.query({ id });
  expect(used.keys[0]?.lastUsedAt).toEqual(expect.any(String));

  await expectRefusal(agentsOf(), 401, "INVALID_KEY");
  await expectRefusal(agentsOf(`${key}x`), 401, "INVALID_KEY");
  await app.db.update(schema.integrationKeys).set({ expiresAt: new Date(Date.now() - 1000) });
  await expectRefusal(agentsOf(key), 401, "INVALID_KEY");
  await app.db.update(schema.integrationKeys).set({ expiresAt: null });
  await admin.trpc.integrations.removeKey.mutate({ id: used.keys[0]?.id ?? "" });
  await expectRefusal(agentsOf(key), 401, "INVALID_KEY");
});

it("answers whole, with the conversation the caller sends, and records only the cost", async () => {
  const agent = await makeAgent();
  const { id, key } = await makeIntegration([agent.id]);
  const response = await ask(key, agent.id, {
    question: "Maxfiy savol",
    history: [{ question: "Oldingi savol", answer: "Oldingi javob" }]
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as PublicAnswer;
  expect(body).toEqual({
    requestId: response.headers.get("x-request-id"),
    answer: "Assalomu alaykum",
    truncated: false,
    sources: [],
    tools: [],
    usage: { inputTokens: 7, outputTokens: 5 }
  });
  const sent = JSON.stringify(ai.seen.at(-1)?.body);
  for (const part of ["Be brief", "Oldingi savol", "Oldingi javob", "Maxfiy savol"]) expect(sent).toContain(part);

  expect(await requestsOf(id)).toMatchObject([
    { id: body.requestId, agentName: agent.name, status: "DONE", inputTokens: 7, outputTokens: 5, error: null }
  ]);
  expect(await admin.trpc.integrations.report.query({ id, days: 1 })).toMatchObject([
    { agentName: agent.name, requests: 1, failed: 0, inputTokens: 7, outputTokens: 5 }
  ]);
  const rows = await app.db.select().from(schema.agentRequests);
  expect(JSON.stringify(rows)).not.toMatch(/Maxfiy|Assalomu|Oldingi/);
});

it("streams named events that end with done", async () => {
  const agent = await makeAgent();
  const { key } = await makeIntegration([agent.id]);
  const response = await ask(key, agent.id, { question: "Salom", stream: true });
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const events = eventsOf(await response.text());
  // What the model thinks to itself stays inside
  expect(events.map(({ event }) => event)).toEqual(["text", "text", "done"]);
  expect(events.at(-1)?.data).toMatchObject({
    requestId: response.headers.get("x-request-id"),
    usage: { inputTokens: 7, outputTokens: 5 }
  });
});

it("records a caller who hangs up and stops the model", async () => {
  const agent = await makeAgent({ modelId: await makeModel("endless") });
  const { id, key } = await makeIntegration([agent.id]);
  const response = await ask(key, agent.id, { question: "Salom", stream: true });
  const reader = response.body?.getReader();
  await reader?.read();
  expect(await requestsOf(id)).toMatchObject([{ status: "RUNNING" }]);
  await reader?.cancel();
  await ai.clientLeft;
  await vi.waitFor(async () => expect(await requestsOf(id)).toMatchObject([{ status: "CANCELLED" }]));
});

it("tells the caller nothing of what broke inside, and administrators everything", async () => {
  const agent = await makeAgent();
  const { id, key } = await makeIntegration([agent.id]);
  const provider = (isActive: boolean) =>
    app.db.update(schema.aiProviders).set({ isActive }).where(eq(schema.aiProviders.id, providerId));
  await provider(false);
  try {
    const { body } = await expectRefusal(ask(key, agent.id), 503, "AGENT_UNAVAILABLE");
    const [request] = await requestsOf(id);
    expect(request).toMatchObject({ status: "FAILED", error: expect.any(String) });
    expect(body.message).not.toContain(request?.error);
    const stream = await ask(key, agent.id, { question: "Salom", stream: true });
    expect(eventsOf(await stream.text())).toMatchObject([
      { event: "error", data: { code: "AGENT_UNAVAILABLE", requestId: stream.headers.get("x-request-id") } }
    ]);
  } finally {
    await provider(true);
  }
});

it("opens only ready agents given to this integration", async () => {
  const [own, foreign, draft] = [await makeAgent(), await makeAgent(), await makeAgent()];
  await app.db.update(schema.agents).set({ status: "DRAFT" }).where(eq(schema.agents.id, draft.id));
  const { id, key, change } = await makeIntegration([own.id, draft.id]);
  expect(await (await agentsOf(key)).json()).toMatchObject({ agents: [{ id: own.id }] });
  for (const agentId of [foreign.id, draft.id, crypto.randomUUID(), "nonsense"])
    await expectRefusal(ask(key, agentId), 404, "AGENT_NOT_FOUND");
  await expectError(admin.trpc.agents.remove.mutate({ id: own.id }), "AGENT_IN_USE");
  await change({ isActive: false });
  await expectRefusal(ask(key, own.id), 403, "INTEGRATION_DISABLED");
  expect(await requestsOf(id)).toEqual([]);
});

it("explains a wrong request", async () => {
  const agent = await makeAgent();
  const { key } = await makeIntegration([agent.id]);
  const { body } = await expectRefusal(ask(key, agent.id, { question: " ", stram: true }), 400, "INVALID_REQUEST");
  expect(Object.keys(body.fields ?? {})).toContain("question");
  await expectRefusal(ask(key, agent.id, "{"), 400, "INVALID_REQUEST");
  await expectRefusal(ask(key, agent.id, { question: "x".repeat(1_100_000) }), 413, "PAYLOAD_TOO_LARGE");
  const path = `/api/v1/agents/${agent.id}/answers`;
  const headers = { authorization: `Bearer ${key}`, "content-type": "application/json" };
  const init = { method: "POST", headers, body: '{"question":"Salom"}' };
  await expectRefusal(app.send(path, init, "", "https://evil.example"), 403, "FOREIGN_ORIGIN");
  // The key is asked first: a stranger learns nothing of the rest
  await expectRefusal(ask("wrong", agent.id, "{"), 401, "INVALID_KEY");
});

it("counts what an agent was asked, by time, system and end", async () => {
  const [agent, other] = [await makeAgent(), await makeAgent()];
  const first = await makeIntegration([agent.id, other.id]);
  const second = await makeIntegration([agent.id]);
  await ask(first.key, agent.id);
  await ask(second.key, agent.id);
  await ask(first.key, other.id);
  const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
  const past = { integrationId: first.id, agentId: agent.id, agentName: agent.name };
  await app.db.insert(schema.agentRequests).values([
    { ...past, status: "FAILED", error: "Model o'chiq", totalMs: 9000, createdAt: ago(48) },
    { ...past, status: "FAILED", error: "Model o'chiq", createdAt: ago(49) },
    { ...past, status: "CANCELLED", createdAt: ago(24 * 60) },
    { ...past, status: "RUNNING" },
    // Left by a stop of the server
    { ...past, status: "RUNNING", createdAt: ago(5) }
  ]);
  const statistics = (days: 1 | 7 | 30 | 90) => admin.trpc.agents.statistics.query({ id: agent.id, days });

  const week = await statistics(7);
  expect(week.running).toBe(1);
  expect(week.totals).toMatchObject({ requests: 6, done: 2, failed: 2, cancelled: 0, inputTokens: 14 });
  expect(week.totals.averageMs).toBeLessThan(9000);
  expect(week.integrations.map(({ id, requests }) => ({ id, requests }))).toEqual([
    { id: first.id, requests: 5 },
    { id: second.id, requests: 1 }
  ]);
  expect(week.errors).toMatchObject([{ message: "Model o'chiq", count: 2 }]);
  expect(week.timeline).toHaveLength(7);
  expect(week.timeline.at(-1)).toMatchObject({ done: 2, failed: 0, inputTokens: 14, outputTokens: 10 });
  expect(week.timeline[0]).toMatchObject({ done: 0, inputTokens: 0, averageMs: null });
  // Midnight in Tashkent
  expect(week.timeline[0]?.from).toMatch(/T19:00:00/);

  const day = await statistics(1);
  expect(day.timeline).toHaveLength(24);
  expect(day.totals.failed).toBe(0);
  const quarter = await statistics(90);
  expect(quarter.timeline.reduce((sum, { cancelled }) => sum + cancelled, 0)).toBe(1);

  const failures = await admin.trpc.agents.requests.query({ id: agent.id, page: 1, size: 10, status: "FAILED" });
  expect(failures).toMatchObject({ total: 2, items: [{ agentName: agent.name }, {}] });
  const usage = await admin.trpc.agents.usage.query();
  expect(usage.find(({ agentId }) => agentId === agent.id)).toMatchObject({ requests: 6, running: 1 });
  expect(usage.find(({ agentId }) => agentId === other.id)).toMatchObject({ requests: 1, running: 0 });

  const stranger = await makePerson(["INTEGRATION_READ"]);
  await expectError(stranger.trpc.agents.statistics.query({ id: agent.id, days: 7 }), "ACCESS_DENIED");
  await expectError(
    admin.trpc.agents.statistics.query({ id: "00000000-0000-4000-8000-000000000000", days: 7 }),
    "AGENT_NOT_FOUND"
  );
});

it("keeps to the limits, also when questions come at once", async () => {
  const agent = await makeAgent();
  const { id, key, change } = await makeIntegration([agent.id], { requestsPerMinute: 3 });
  const statuses = (await Promise.all(Array.from({ length: 8 }, () => ask(key, agent.id)))).map(({ status }) => status);
  expect(statuses.sort()).toEqual([200, 200, 200, 429, 429, 429, 429, 429]);
  const { headers } = await expectRefusal(ask(key, agent.id), 429, "RATE_LIMITED");
  const wait = Number(headers.get("retry-after"));
  expect(wait).toBeGreaterThan(0);
  expect(wait).toBeLessThanOrEqual(60);

  await change({ requestsPerMinute: 100, tokensPerDay: 1000 });
  expect((await ask(key, agent.id)).status).toBe(200);
  await app.db.insert(schema.agentRequests).values({ integrationId: id, agentName: "x", inputTokens: 990 });
  const day = await expectRefusal(ask(key, agent.id), 429, "DAILY_LIMIT_REACHED");
  expect(Number(day.headers.get("retry-after"))).toBeGreaterThan(0);
  // Another integration has limits of its own
  const other = await makeIntegration([agent.id]);
  expect((await ask(other.key, agent.id)).status).toBe(200);
});

it("gives personal tools only for a named user, to systems that take the name", async () => {
  const server = await admin.trpc.tools.servers.create.mutate({
    name: "Registry",
    kind: "rest",
    baseUrls: [systems.origin],
    authKind: "bearer",
    authHeader: "",
    userHeader: "",
    secret: SYSTEM_KEY,
    isExternal: false,
    internalOnly: true,
    isActive: true
  });
  await admin.trpc.tools.create.mutate({
    serverId: server.id,
    name: "my_licenses",
    title: "My licenses",
    description: "Finds",
    access: "READ",
    request: { method: "GET", url: `${systems.origin}/api/licenses`, params: [] }
  });
  const [tool] = await admin.trpc.tools.list.query({ serverId: server.id });
  const toolId = tool?.id ?? "";
  expect(tool?.isPersonal).toBe(true);
  const agent = await makeAgent({ toolIds: [toolId] });
  const { id, key, change } = await makeIntegration([agent.id]);
  ai.tool.wanted = { name: "my_licenses", input: {} };
  const user = { id: "user-7" };
  const toolsOffered = () => ai.seen.at(-1)?.body.tools !== undefined;
  const closed = async () => (await admin.trpc.integrations.get.query({ id })).agents[0]?.closedTools;

  // Nobody's name: the owner of the key would be shown
  await ask(key, agent.id);
  expect(toolsOffered()).toBe(false);
  expect(await closed()).toEqual(["My licenses"]);
  await expectRefusal(ask(key, agent.id, { question: "Salom", user }), 403, "USER_NOT_ALLOWED");
  await change({ actsForUsers: true });
  // The system does not know users yet
  await ask(key, agent.id, { question: "Salom", user });
  expect(toolsOffered()).toBe(false);
  expect(systems.seen).toEqual([]);

  const { kind: _, hasSecret: __, toolCount: ___, readableCount: ____, agents: _____, ...details } = server;
  await admin.trpc.tools.servers.update.mutate({ ...details, authHeader: "", userHeader: "X-User-Id" });
  expect(await closed()).toEqual([]);
  await ask(key, agent.id);
  expect(systems.seen).toEqual([]);
  const answer = await (await ask(key, agent.id, { question: "Salom", user })).json();
  expect(answer).toMatchObject({ tools: [{ title: "My licenses", system: "Registry", ok: true }] });
  expect(systems.seen).toHaveLength(1);
  expect(systems.seen[0]?.headers["x-user-id"]).toBe("user-7");
  await expectRefusal(
    ask(key, agent.id, { question: "Salom", user: { id: "a\r\nx-admin: 1" } }),
    400,
    "INVALID_REQUEST"
  );

  // Marked as the same for everybody, it needs no name
  await admin.trpc.tools.setPersonal.mutate({ ids: [toolId], isPersonal: false });
  await ask(key, agent.id);
  expect(systems.seen).toHaveLength(2);
  expect(systems.seen[1]?.headers["x-user-id"]).toBeUndefined();
});

it("lets only those with the right manage integrations", async () => {
  const agent = await makeAgent();
  const { id } = await makeIntegration([]);
  const reader = await makePerson(["INTEGRATION_READ"]);
  expect((await reader.trpc.integrations.list.query()).length).toBeGreaterThan(0);
  await expectError(
    reader.trpc.integrations.createKey.mutate({ integrationId: id, name: "x", days: null }),
    "ACCESS_DENIED"
  );
  const manager = await makePerson(["INTEGRATION_READ", "INTEGRATION_MANAGE"]);
  await expectError(manager.trpc.integrations.setAgents.mutate({ id, agentIds: [agent.id] }), "MISSING_PERMISSIONS");
  for (let count = 1; count < 5; count += 1)
    await manager.trpc.integrations.createKey.mutate({ integrationId: id, name: `Key ${count}`, days: 90 });
  await expectError(
    manager.trpc.integrations.createKey.mutate({ integrationId: id, name: "x", days: 90 }),
    "INTEGRATION_TOO_MANY_KEYS"
  );
  await manager.trpc.integrations.remove.mutate({ id });
  await expectError(manager.trpc.integrations.get.query({ id }), "INTEGRATION_NOT_FOUND");
});

it("describes itself without a key", async () => {
  const response = await app.send("/api/v1/openapi.json");
  const document = (await response.json()) as typeof openApiDocument;
  expect(document.openapi).toBe("3.1.0");
  const refs = [...JSON.stringify(document).matchAll(/#\/components\/schemas\/(\w+)/g)].map(([, name = ""]) => name);
  for (const name of refs) expect(document.components.schemas).toHaveProperty(name);
  expect(document.components.schemas.AnswerRequest).toMatchObject({ required: ["question"] });
});
