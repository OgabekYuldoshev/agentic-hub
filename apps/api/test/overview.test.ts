import { schema } from "@agentic-hub/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { GOOD_KEY, startFakeAiServer } from "./fake-ai-server.ts";
import { ADMIN, startApp, type TestApp } from "./harness.ts";

let app: TestApp;
let ai: Awaited<ReturnType<typeof startFakeAiServer>>;
let admin: Awaited<ReturnType<TestApp["browser"]>>;
let providerId: string;
let modelId: string;

const provider = { name: "Server", kind: "openai-compatible", isExternal: false, isActive: true } as const;
const model = {
  purpose: "CHAT",
  modelId: "m",
  name: "Model",
  contextWindow: null,
  supportsTools: true,
  supportsVision: false,
  isActive: true
} as const;

beforeAll(async () => {
  [app, ai] = await Promise.all([startApp("overview"), startFakeAiServer()]);
  admin = await app.browser(ADMIN.email, ADMIN.password);
  const made = await admin.trpc.ai.providers.create.mutate({
    ...provider,
    baseUrl: `${ai.origin}/v1`,
    apiKey: GOOD_KEY
  });
  providerId = made.id;
  modelId = (await admin.trpc.ai.models.create.mutate({ ...model, providerId })).id;
});
afterAll(() => Promise.all([app.stop(), ai.stop()]));

async function makeAgent(name: string, status: "ACTIVE" | "DRAFT" = "ACTIVE") {
  const agent = await admin.trpc.agents.create.mutate({ name, description: "", status, modelId });
  await admin.trpc.agents.configure.mutate({ id: agent.id, instructions: "Be brief" });
  return agent;
}

const overview = () => admin.trpc.overview.get.query();
const problemsOf = async (name: string) =>
  (await overview()).problems
    .filter(({ subject }) => subject.name === name)
    .map(({ level, message }) => `${level} ${message}`);

it("is calm while everything works", async () => {
  await makeAgent("Healthy");
  await makeAgent("Unfinished", "DRAFT");
  const { problems, agents, usage, models, users } = await overview();
  expect(problems).toEqual([]);
  expect(agents).toMatchObject([
    { name: "Healthy", health: "OK", issues: [], requests: 0 },
    { name: "Unfinished", health: "DRAFT" }
  ]);
  expect(usage).toMatchObject({ running: 0, day: { requests: 0 } });
  expect(usage?.week).toHaveLength(7);
  expect({ models, users }).toEqual({ models: { models: 1, providers: 1 }, users: { total: 1, blocked: 0 } });
});

it("tells an agent that fails now from one that failed at times", async () => {
  const [broken, shaky, recovered] = [
    await makeAgent("Broken"),
    await makeAgent("Shaky"),
    await makeAgent("Recovered")
  ];
  const integration = await admin.trpc.integrations.create.mutate({
    name: "Portal",
    description: "",
    isActive: true,
    requestsPerMinute: 10,
    tokensPerDay: null,
    actsForUsers: false
  });
  const asked = (agent: { id: string; name: string }, ends: ("DONE" | "FAILED")[]) =>
    ends.map((status, index) => ({
      integrationId: integration.id,
      agentId: agent.id,
      agentName: agent.name,
      status,
      error: status === "FAILED" ? `Sabab ${index}` : null,
      // The first of them is the oldest
      createdAt: new Date(Date.now() - (ends.length - index) * 1000)
    }));
  await app.db
    .insert(schema.agentRequests)
    .values([
      ...asked(broken, ["DONE", "FAILED", "FAILED", "FAILED"]),
      ...asked(shaky, ["FAILED", "FAILED", "DONE"]),
      ...asked(recovered, ["FAILED", ...Array<"DONE">(19).fill("DONE")])
    ]);
  expect(await problemsOf("Broken")).toEqual(["CRITICAL Oxirgi so'rovlarga javob bera olmadi: Sabab 3"]);
  expect(await problemsOf("Shaky")).toEqual(["WARNING 24 soatda 3 ta javobdan 2 tasi xatolik"]);
  expect(await problemsOf("Recovered")).toEqual([]);
  const { agents, usage } = await overview();
  expect(agents?.map(({ name, health }) => `${name} ${health}`)).toEqual([
    "Broken DOWN",
    "Shaky WARNING",
    "Healthy OK",
    "Recovered OK",
    "Unfinished DRAFT"
  ]);
  expect(usage?.day).toMatchObject({ requests: 27, failed: 6 });
});

it("names what is missing in an integration and a knowledge base", async () => {
  expect(await problemsOf("Portal")).toEqual([
    "WARNING Agent biriktirilmagan: tizim hech narsa so'ray olmaydi",
    "WARNING Ishlaydigan API kalit yo'q"
  ]);
  const { id = "" } = (await admin.trpc.integrations.list.query())[0] ?? {};
  const draft = (await overview()).agents?.find(({ name }) => name === "Unfinished");
  await admin.trpc.integrations.setAgents.mutate({ id, agentIds: [draft?.id ?? ""] });
  await admin.trpc.integrations.createKey.mutate({ integrationId: id, name: "Test", days: 90 });
  await app.db.update(schema.integrationKeys).set({ expiresAt: new Date(Date.now() + 4.5 * 86_400_000) });
  expect(await problemsOf("Portal")).toEqual([
    "WARNING API orqali javob bermaydi: Unfinished",
    `WARNING "Test" kalitining muddati 5 kunda tugaydi`
  ]);

  const [base] = await app.db.insert(schema.knowledgeBases).values({ name: "Laws", internalOnly: true }).returning();
  const [agent] = await app.db.select().from(schema.agents).where(eq(schema.agents.name, "Healthy"));
  if (!base || !agent) throw new Error("Not made");
  await app.db.insert(schema.agentKnowledgeBases).values({ agentId: agent.id, knowledgeBaseId: base.id });
  await app.db.insert(schema.knowledgeDocuments).values({
    knowledgeBaseId: base.id,
    name: "a.pdf",
    storageKey: "a",
    size: 1,
    contentHash: "a",
    status: "FAILED",
    authorLabel: "a"
  });
  expect(await problemsOf("Laws")).toEqual([
    "WARNING 1 ta hujjat o'qilmadi",
    "WARNING Agent foydalanadi, lekin tayyor hujjat yo'q"
  ]);
});

it("reports a server that does not answer once, and its agents as down", async () => {
  await admin.trpc.ai.providers.update.mutate({
    ...provider,
    id: providerId,
    baseUrl: "http://127.0.0.1:1/v1",
    apiKey: GOOD_KEY
  });
  const { problems, agents } = await overview();
  expect(problems[0]).toMatchObject({ level: "CRITICAL", subject: { type: "provider", name: "Server" } });
  expect(problems[0]?.message).toContain("4 ta agent ishlamaydi");
  expect(agents?.find(({ name }) => name === "Healthy")).toMatchObject({
    health: "DOWN",
    issues: ["Model serveri javob bermayapti"]
  });

  await admin.trpc.ai.models.update.mutate({ ...model, id: modelId, isActive: false });
  expect(await problemsOf("Healthy")).toEqual([`CRITICAL "Model" modeli o'chirib qo'yilgan`]);
});

it("shows each person only their part", async () => {
  const role = await admin.trpc.roles.create.mutate({
    code: "LIBRARIAN",
    name: "Librarian",
    description: "",
    permissions: ["KNOWLEDGE_READ"]
  });
  const email = "librarian@example.com";
  await admin.trpc.users.create.mutate({ email, password: "Password1", fullName: "Person", roleIds: [role.id] });
  const person = await app.browser(email, "Password1");
  const seen = await person.trpc.overview.get.query();
  expect(seen).toMatchObject({ agents: null, usage: null, tools: null, models: null, integrations: null, users: null });
  expect(seen.knowledge).toEqual({ bases: 1, documents: 1, pending: 0 });
  expect(new Set(seen.problems.map(({ subject }) => subject.type))).toEqual(new Set(["knowledgeBase"]));
});
