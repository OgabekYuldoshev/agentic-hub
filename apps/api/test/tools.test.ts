import type { AiTryEvent, Permission, ToolRequest } from "@agentic-hub/contracts";
import { schema } from "@agentic-hub/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

import { dropCitationsAfterTools } from "../src/modules/knowledge/grounded-answer.ts";
import { expectError } from "./expect-error.ts";
import { GOOD_KEY, startFakeAiServer } from "./fake-ai-server.ts";
import { SYSTEM_KEY, startFakeSystems } from "./fake-systems.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

let app: TestApp;
let ai: Awaited<ReturnType<typeof startFakeAiServer>>;
let systems: Awaited<ReturnType<typeof startFakeSystems>>;
let admin: Awaited<ReturnType<TestApp["browser"]>>;
let modelId: string;
let serial = 0;

beforeAll(async () => {
  [app, ai, systems] = await Promise.all([startApp("tools"), startFakeAiServer(), startFakeSystems()]);
  admin = await app.browser(ADMIN.email, ADMIN.password);
  modelId = await makeModel();
});
afterAll(() => Promise.all([app.stop(), ai.stop(), systems.stop()]));
beforeEach(() => {
  ai.tool.wanted = null;
  systems.seen.length = 0;
  systems.mcp.tools = [
    { name: "find_license", readOnly: true, answer: (number) => `License ${number} is valid` },
    { name: "close_license", readOnly: false, answer: () => "closed" },
    { name: "unmarked", answer: () => "?" }
  ];
});

async function makeModel(input: { model?: string; supportsTools?: boolean; isExternal?: boolean } = {}) {
  serial += 1;
  const provider = await admin.trpc.ai.providers.create.mutate({
    name: `Provider ${serial}`,
    kind: "openai-compatible",
    baseUrl: `${ai.origin}/v1`,
    apiKey: GOOD_KEY,
    isExternal: input.isExternal ?? false,
    isActive: true
  });
  const { id } = await admin.trpc.ai.models.create.mutate({
    providerId: provider.id,
    purpose: "CHAT",
    modelId: input.model ?? "m",
    name: `Model ${serial}`,
    contextWindow: null,
    supportsTools: input.supportsTools ?? true,
    supportsVision: false,
    isActive: true
  });
  return id;
}

type ServerInput = Parameters<typeof admin.trpc.tools.servers.create.mutate>[0];

function serverInput(input: Partial<ServerInput> = {}): ServerInput {
  serial += 1;
  return {
    name: `System ${serial}`,
    kind: "mcp",
    baseUrls: [input.kind === "rest" ? systems.origin : `${systems.origin}/mcp`],
    authKind: "bearer",
    authHeader: "",
    secret: SYSTEM_KEY,
    isExternal: false,
    internalOnly: true,
    isActive: true,
    ...input
  };
}

const makeServer = (input?: Partial<ServerInput>) => admin.trpc.tools.servers.create.mutate(serverInput(input));
const sync = (id: string) => admin.trpc.tools.servers.sync.mutate({ id });
const toolsOf = (serverId: string) => admin.trpc.tools.list.query({ serverId });

async function toolNamed(serverId: string, name: string) {
  const tool = (await toolsOf(serverId)).find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`No tool ${name}`);
  return tool;
}

/** An MCP client of an earlier test may still be hanging up. */
const apiCalls = () => systems.seen.filter(({ url }) => url.startsWith("/api"));

const licenseRequest = (): ToolRequest => ({
  method: "GET",
  url: `${systems.origin}/api/licenses/{number}`,
  params: [
    { name: "number", place: "path", type: "string", description: "Number", required: true },
    { name: "year", place: "query", type: "integer", description: "Year", required: false }
  ]
});

async function makeRestTool(serverId: string, request: ToolRequest = licenseRequest()) {
  serial += 1;
  const name = `tool_${serial}`;
  await admin.trpc.tools.create.mutate({
    serverId,
    name,
    title: `Tool ${serial}`,
    description: "Finds",
    access: "READ",
    request
  });
  return toolNamed(serverId, name);
}

const settings = { instructions: "Be brief", internalOnly: true, knowledgeBaseIds: [], maxOutputTokens: 500 };

function makeAgent(model = modelId) {
  serial += 1;
  return admin.trpc.agents.create.mutate({
    name: `Agent ${serial}`,
    description: "",
    status: "ACTIVE",
    modelId: model
  });
}

const configure = (id: string, toolIds: string[], internalOnly = true) =>
  admin.trpc.agents.configure.mutate({ id, ...settings, internalOnly, toolIds });

async function ask(toolIds: string[], input: { modelId?: string; internalOnly?: boolean } = {}) {
  const events: AiTryEvent[] = [];
  const stream = await admin.trpc.agents.try.mutate({ modelId, prompt: "License 7?", ...settings, toolIds, ...input });
  for await (const event of stream) events.push(event);
  return events;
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

it("keeps the key of a system sealed and never sends it to another server", async () => {
  const server = await makeServer();
  expect(server).toMatchObject({ hasSecret: true, toolCount: 0 });
  expect(JSON.stringify(server)).not.toContain(SYSTEM_KEY);
  const [row] = await app.db.select().from(schema.toolServers).where(eq(schema.toolServers.id, server.id));
  expect(row?.secretSealed).not.toContain(SYSTEM_KEY);

  const { kind: _, secret: __, ...details } = serverInput();
  const update = (input: object) =>
    admin.trpc.tools.servers.update.mutate({ id: server.id, ...details, authHeader: "", ...input });
  await expectError(update({ baseUrls: ["http://127.0.0.1:1/mcp"] }), "TOOL_SECRET_REQUIRED");
  expect(await update({ name: "Renamed" })).toMatchObject({ name: "Renamed", hasSecret: true });
  expect(await sync(server.id)).toMatchObject({ total: 3 });
  expect(await update({ name: "Renamed", authKind: "none" })).toMatchObject({ hasSecret: false });
  await expectError(sync(server.id), "TOOL_UNAVAILABLE");
  await expectError(update({ authKind: "bearer" }), "TOOL_SECRET_REQUIRED");
  await expectError(makeServer({ name: "RENAMED" }), "TOOL_SERVER_NAME_TAKEN");
  // A JWT is longer than a plain key
  expect(await makeServer({ secret: "x".repeat(7000) })).toMatchObject({ hasSecret: true });

  const audit = await app.db.select().from(schema.auditLogs).where(eq(schema.auditLogs.entityId, server.id));
  expect(audit.length).toBeGreaterThan(2);
  expect(JSON.stringify(audit)).not.toContain(SYSTEM_KEY);
});

it("takes over the tools of an MCP server and opens only those that say they only read", async () => {
  const server = await makeServer();
  expect(await sync(server.id)).toEqual({ total: 3, added: 3, removed: 0, closed: [] });
  const access = async () => Object.fromEntries((await toolsOf(server.id)).map((tool) => [tool.name, tool.access]));
  expect(await access()).toEqual({ find_license: "READ", close_license: "WRITE", unmarked: "WRITE" });

  const find = await toolNamed(server.id, "find_license");
  const unmarked = await toolNamed(server.id, "unmarked");
  await admin.trpc.tools.setAccess.mutate({ ids: [unmarked.id], access: "READ" });
  const agent = await makeAgent();
  await configure(agent.id, [find.id]);
  await expectError(admin.trpc.tools.setAccess.mutate({ ids: [find.id], access: "WRITE" }), "TOOL_IN_USE");

  // The server takes its word back for one tool, drops the others; what an administrator opened stays open
  systems.mcp.tools = [
    { name: "find_license", readOnly: false, answer: () => "" },
    { name: "unmarked", answer: () => "" }
  ];
  expect(await sync(server.id)).toEqual({ total: 2, added: 0, removed: 1, closed: ["Title of find_license"] });
  expect(await access()).toEqual({ find_license: "WRITE", unmarked: "READ" });
  expect((await admin.trpc.agents.get.query({ id: agent.id })).tools).toMatchObject([{ id: find.id, isUsable: false }]);

  systems.mcp.tools = [];
  await sync(server.id);
  // An agent has it: it stays to be seen
  expect(await toolsOf(server.id)).toMatchObject([{ name: "find_license", isMissing: true }]);
  await expectError(admin.trpc.tools.servers.remove.mutate({ id: server.id }), "TOOL_SERVER_IN_USE");
  await configure(agent.id, []);
  await admin.trpc.tools.servers.remove.mutate({ id: server.id });
  expect(await toolsOf(server.id)).toEqual([]);
});

it("turns the arguments into a REST request, and only the described ones", async () => {
  const server = await makeServer({ kind: "rest", authKind: "header", authHeader: "X-Key" });
  const tool = await makeRestTool(server.id);
  expect(tool.inputSchema).toMatchObject({ required: ["number"], properties: { year: { type: "integer" } } });
  const run = async (id: string, input: Record<string, unknown>) => admin.trpc.tools.run.mutate({ id, input });

  expect(await run(tool.id, { number: "a/b?c", year: 2024 })).toMatchObject({ ok: true });
  expect(apiCalls()[0]).toMatchObject({ method: "GET", url: "/api/licenses/a%2Fb%3Fc?year=2024" });
  expect(apiCalls()[0]?.headers["x-key"]).toBe(SYSTEM_KEY);

  systems.seen.length = 0;
  for (const input of [{}, { number: ".." }, { number: "" }, { number: "1", year: "x" }, { number: "1", admin: true }])
    expect(await run(tool.id, input)).toMatchObject({ ok: false });
  expect(apiCalls()).toEqual([]);

  const post = await makeRestTool(server.id, {
    method: "POST",
    url: `${systems.origin}/api/search`,
    params: [{ name: "text", place: "body", type: "string", description: "Text", required: true }]
  });
  await run(post.id, { text: "notarius" });
  expect(apiCalls()[0]).toMatchObject({ method: "POST", url: "/api/search", body: '{"text":"notarius"}' });

  const at = async (path: string) =>
    run((await makeRestTool(server.id, { method: "GET", url: `${systems.origin}/api${path}`, params: [] })).id, {});
  expect(await at("/broken")).toMatchObject({ ok: false, output: "tizim 500 qaytardi: database is down" });
  expect(await at("/file")).toMatchObject({ ok: false });
  const long = await at("/long");
  expect(long.ok).toBe(true);
  expect(long.output.length).toBeLessThan(13_000);
  systems.seen.length = 0;
  expect(await at("/moved")).toMatchObject({ ok: false });
  expect(apiCalls()).toHaveLength(1);
});

it("refuses descriptions of a request that cannot work", async () => {
  const server = await makeServer({ kind: "rest" });
  const [number] = licenseRequest().params;
  if (!number) throw new Error("No parameter");
  const refused: ToolRequest[] = [
    { ...licenseRequest(), url: "/licenses", params: [] },
    { ...licenseRequest(), url: `${systems.origin}/../admin`, params: [] },
    { ...licenseRequest(), url: `${systems.origin}/a?b=c`, params: [] },
    { ...licenseRequest(), url: "https://{number}.example.com/a" },
    { ...licenseRequest(), url: "https://user@example.com/{number}" },
    { ...licenseRequest(), params: [] },
    { ...licenseRequest(), params: [number, number] },
    { ...licenseRequest(), params: [{ ...number, required: false }] },
    { method: "GET", url: `${systems.origin}/a`, params: [{ ...number, place: "body" }] }
  ];
  for (const request of refused) await expect(makeRestTool(server.id, request)).rejects.toThrow();
  const mcp = await makeServer();
  await expectError(makeRestTool(mcp.id), "TOOL_SERVER_WRONG_KIND");
  await expectError(sync(server.id), "TOOL_SERVER_WRONG_KIND");
  await expect(makeServer({ isExternal: true, internalOnly: true })).rejects.toThrow();
});

it("lets the model call a tool and shows the call", async () => {
  const server = await makeServer();
  await sync(server.id);
  const find = await toolNamed(server.id, "find_license");
  ai.tool.wanted = { name: "find_license", input: { number: "7" } };
  const events = await ask([find.id]);
  expect(events.map(({ type }) => type)).toEqual(["tool-call", "tool-result", "text", "done"]);
  expect(events[0]).toMatchObject({ title: find.title, serverName: server.name, input: { number: "7" } });
  expect(events[1]).toMatchObject({ ok: true, output: "License 7 is valid" });
  expect(events[2]).toMatchObject({ text: expect.stringContaining("License 7 is valid") });

  // A failure goes to the model, not to the reader as the end of the answer
  systems.mcp.tools = [
    {
      name: "find_license",
      readOnly: true,
      answer: () => {
        throw new Error("no such license");
      }
    }
  ];
  const failed = await ask([find.id]);
  expect(failed.map(({ type }) => type)).toEqual(["tool-call", "tool-result", "text", "done"]);
  expect(failed[1]).toMatchObject({ ok: false, output: expect.stringContaining("no such license") });
});

it("stops a model that never stops calling", async () => {
  const server = await makeServer({ kind: "rest" });
  const tool = await makeRestTool(server.id);
  ai.tool.wanted = { name: tool.name, input: { number: "1" } };
  const events = await ask([tool.id], { modelId: await makeModel({ model: "insistent" }) });
  expect(events.filter(({ type }) => type === "tool-call")).toHaveLength(7);
  expect(events.slice(-2).map(({ type }) => type)).toEqual(["text", "done"]);
});

it("keeps data inside the network from both sides", async () => {
  const inside = await makeServer();
  const outside = await makeServer({ isExternal: true, internalOnly: false });
  await Promise.all([sync(inside.id), sync(outside.id)]);
  const [internal, external, closed] = await Promise.all([
    toolNamed(inside.id, "find_license"),
    toolNamed(outside.id, "find_license"),
    toolNamed(inside.id, "close_license")
  ]);
  const agent = await makeAgent();
  await expectError(configure(agent.id, [internal.id], false), "TOOL_NEEDS_INTERNAL_AGENT");
  await expectError(configure(agent.id, [external.id]), "TOOL_OUTSIDE_NETWORK");
  await expectError(configure(agent.id, [closed.id]), "TOOL_CHANGES_DATA");
  await expectError(configure(agent.id, [crypto.randomUUID()]), "TOOL_NOT_FOUND");
  await expectError(ask([internal.id], { internalOnly: false }), "TOOL_NEEDS_INTERNAL_AGENT");
  await expectError(ask([external.id]), "TOOL_OUTSIDE_NETWORK");
  await expectError(ask([closed.id]), "TOOL_CHANGES_DATA");
  await expectError(admin.trpc.tools.run.mutate({ id: closed.id, input: {} }), "TOOL_CHANGES_DATA");

  await configure(agent.id, [internal.id]);
  const { kind: _, secret: __, ...details } = serverInput();
  const move = { id: inside.id, ...details, isExternal: true, internalOnly: false };
  await expectError(admin.trpc.tools.servers.update.mutate(move), "TOOL_OUTSIDE_NETWORK");
  const open = { id: inside.id, ...details, internalOnly: false };
  await admin.trpc.tools.servers.update.mutate(open);
  await configure(agent.id, [internal.id], false);
  await expectError(
    admin.trpc.tools.servers.update.mutate({ ...open, internalOnly: true }),
    "TOOL_NEEDS_INTERNAL_AGENT"
  );
});

it("gives tools only to models that can call them, and only from those who may see them", async () => {
  const server = await makeServer();
  await sync(server.id);
  const find = await toolNamed(server.id, "find_license");
  const plain = await makeModel({ supportsTools: false });
  const agent = await makeAgent(plain);
  await expectError(configure(agent.id, [find.id]), "AI_MODEL_WITHOUT_TOOLS");
  await expectError(ask([find.id], { modelId: plain }), "AI_MODEL_WITHOUT_TOOLS");

  const able = await makeAgent();
  await configure(able.id, [find.id]);
  const { id, name } = able;
  const update = { id, name, description: "", status: "ACTIVE" as const, modelId: plain };
  await expectError(admin.trpc.agents.update.mutate(update), "AI_MODEL_WITHOUT_TOOLS");
  const model = { id: modelId, modelId: "m", name: "Able", contextWindow: null, supportsVision: false, isActive: true };
  await expectError(admin.trpc.ai.models.update.mutate({ ...model, supportsTools: false }), "AI_MODEL_TOOLS_IN_USE");

  const editor = await makePerson(["AGENT_READ", "AGENT_MANAGE"]);
  await expectError(editor.trpc.tools.servers.list.query(), "ACCESS_DENIED");
  const kept = { id, ...settings, toolIds: [find.id] };
  // What is already there stays theirs to keep, not to add
  await editor.trpc.agents.configure.mutate(kept);
  await editor.trpc.agents.configure.mutate({ ...kept, toolIds: [] });
  await expectError(editor.trpc.agents.configure.mutate(kept), "MISSING_PERMISSIONS");
  const reader = await makePerson(["TOOL_READ"]);
  expect(await reader.trpc.tools.options.query()).not.toHaveLength(0);
  await expectError(reader.trpc.tools.run.mutate({ id: find.id, input: {} }), "ACCESS_DENIED");
});

it("calls a REST API at its own domains only", async () => {
  const other = systems.origin.replace("127.0.0.1", "localhost");
  const server = await makeServer({ kind: "rest", baseUrls: [`${systems.origin}/api/v1`, systems.origin] });
  // Only the domain counts, once
  expect(server.baseUrls).toEqual([systems.origin]);
  const request: ToolRequest = { method: "GET", url: `${other}/api/a`, params: [] };
  await expectError(makeRestTool(server.id, request), "TOOL_ADDRESS_UNKNOWN");

  const { kind: _, secret: __, ...details } = serverInput({ kind: "rest" });
  const update = (input: object) => admin.trpc.tools.servers.update.mutate({ id: server.id, ...details, ...input });
  const both = [systems.origin, other];
  await expectError(update({ baseUrls: both }), "TOOL_SECRET_REQUIRED");
  await update({ baseUrls: both, secret: SYSTEM_KEY });
  const tool = await makeRestTool(server.id, request);
  await makeRestTool(server.id);
  expect(await admin.trpc.tools.run.mutate({ id: tool.id, input: {} })).toMatchObject({ ok: true });
  await expectError(update({ baseUrls: [systems.origin] }), "TOOL_ADDRESS_IN_USE");
  await admin.trpc.tools.remove.mutate({ id: tool.id });
  // Fewer addresses need no key again
  expect(await update({ baseUrls: [systems.origin] })).toMatchObject({ baseUrls: [systems.origin], hasSecret: true });

  await expect(makeServer({ baseUrls: both })).rejects.toThrow();
});

it("knows from the method whether a request changes anything", async () => {
  const server = await makeServer({ kind: "rest" });
  const create = (method: ToolRequest["method"], access: "READ" | "WRITE", place: "query" | "body" = "query") => {
    serial += 1;
    return admin.trpc.tools.create.mutate({
      serverId: server.id,
      name: `tool_${serial}`,
      title: `${method} ${access}`,
      description: "Does",
      access,
      request: {
        method,
        url: `${systems.origin}/api/x`,
        params: [{ name: "text", place, type: "string", description: "Text", required: true }]
      }
    });
  };
  for (const method of ["PUT", "PATCH", "DELETE"] as const) {
    await expect(create(method, "READ")).rejects.toThrow();
    await create(method, "WRITE", method === "DELETE" ? "query" : "body");
  }
  await expect(create("GET", "WRITE")).rejects.toThrow();
  await expect(create("DELETE", "WRITE", "body")).rejects.toThrow();
  await create("POST", "READ", "body");
  await create("POST", "WRITE", "body");

  const saved = await toolsOf(server.id);
  expect(saved).toHaveLength(5);
  const remove = saved.find(({ title }) => title === "DELETE WRITE");
  if (!remove) throw new Error("No tool");
  // Neither run by hand nor opened past its method
  await expectError(admin.trpc.tools.run.mutate({ id: remove.id, input: { text: "a" } }), "TOOL_CHANGES_DATA");
  await expectError(admin.trpc.tools.setAccess.mutate({ ids: [remove.id], access: "READ" }), "TOOL_SERVER_WRONG_KIND");
  expect(apiCalls()).toEqual([]);
});

it("saves what is attached apart from the rest of the settings", async () => {
  const server = await makeServer({ kind: "rest" });
  const tool = await makeRestTool(server.id);
  const { id } = await makeAgent();
  const before = await admin.trpc.agents.get.query({ id });
  const attached = await admin.trpc.agents.configure.mutate({ id, toolIds: [tool.id] });
  expect(attached.tools.map((one) => one.id)).toEqual([tool.id]);
  expect(attached).toMatchObject({ instructions: before.instructions, version: before.version });
  const rewritten = await admin.trpc.agents.configure.mutate({ id, instructions: "Boshqa ko'rsatma" });
  expect(rewritten.tools).toHaveLength(1);
  expect(rewritten.version).toBe(before.version + 1);
});

it("leaves no numbers of passages in what is said after a tool", async () => {
  const text = (value: string) => ({ type: "text" as const, text: value });
  function* events() {
    yield text("Hujjatda bor [1].");
    yield { type: "tool-call" as const, callId: "1", title: "T", serverName: "S", input: {} };
    for (const part of ["A-1 [", "1", "], A-2 [1][2] va [x", "] [2, 3]. Oxiri ", "[2024]", " ["]) yield text(part);
    yield { type: "error" as const, message: "end" };
  }
  let said = "";
  for await (const event of dropCitationsAfterTools(events())) if (event.type === "text") said += event.text;
  expect(said).toBe("Hujjatda bor [1].A-1, A-2 va [x]. Oxiri [2024] [");
});
