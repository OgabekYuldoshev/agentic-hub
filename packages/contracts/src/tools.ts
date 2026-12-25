import { z } from "zod";

import { secretSchema } from "./ai.ts";
import { idSchema } from "./common.ts";

/** How a system is spoken to. An MCP server lists its tools itself; those of a REST API are described by hand. */
export const TOOL_SERVER_KINDS = ["mcp", "rest"] as const;
export type ToolServerKind = (typeof TOOL_SERVER_KINDS)[number];

export const TOOL_AUTH_KINDS = ["none", "bearer", "header"] as const;
export type ToolAuthKind = (typeof TOOL_AUTH_KINDS)[number];

/** Agents only call READ tools: a mistake of a model must not change anything in another system. */
export const TOOL_ACCESS = ["READ", "WRITE"] as const;
export type ToolAccess = (typeof TOOL_ACCESS)[number];

/** Models choose worse the more tools they see, small ones above all. */
export const AGENT_TOOLS_MAX = 20;

const nameSchema = z.string().trim().min(1, "Nomini kiriting").max(100, "Ko'pi bilan 100 ta belgi");

/** Written by `fetch` itself, or able to change where a request ends up. */
const RESERVED_HEADER = /^(?:host|connection|content-length|content-type|transfer-encoding|accept|mcp-.*)$/i;

export const TOOL_ADDRESSES_MAX = 20;

const baseUrlSchema = z
  .string()
  .trim()
  .min(1, "Manzilni kiriting")
  .max(500, "Ko'pi bilan 500 ta belgi")
  .transform((value) => value.replace(/\/+$/, ""))
  .refine(
    // No login, query or fragment
    (value) => /^https?:\/\/[^\s@?#]+$/i.test(value) && z.url().safeParse(value).success,
    "Manzil noto'g'ri. Namuna: https://tizim.example.uz"
  );

const serverDetails = {
  name: nameSchema,
  /** The one address of an MCP server, or the domains a REST API answers at */
  baseUrls: z
    .array(baseUrlSchema)
    .min(1, "Manzilni kiriting")
    .max(TOOL_ADDRESSES_MAX, `Ko'pi bilan ${TOOL_ADDRESSES_MAX} ta manzil`),
  authKind: z.enum(TOOL_AUTH_KINDS),
  /** Only for the `header` kind */
  authHeader: z
    .string()
    .trim()
    .max(100, "Ko'pi bilan 100 ta belgi")
    .regex(/^[A-Za-z0-9-]*$/, "Faqat lotin harflari, raqam va chiziqcha")
    .refine((value) => !RESERVED_HEADER.test(value), "Bu sarlavhani ishlatib bo'lmaydi"),
  /**
   * Where the system is told whose question it is, when an integration names the user. Only for systems that then
   * answer as they would to that user. Empty: the system cannot do it
   */
  userHeader: z
    .string()
    .trim()
    .max(100, "Ko'pi bilan 100 ta belgi")
    .regex(/^[A-Za-z0-9-]*$/, "Faqat lotin harflari, raqam va chiziqcha")
    .refine(
      (value) => !RESERVED_HEADER.test(value) && !/^authorization$/i.test(value),
      "Bu sarlavhani ishlatib bo'lmaydi"
    )
    .default(""),
  /** Stands outside the ministry's network */
  isExternal: z.boolean(),
  /** What it answers may only reach agents that never leave the network */
  internalOnly: z.boolean(),
  isActive: z.boolean()
};

interface ServerRules {
  authKind: ToolAuthKind;
  authHeader: string;
  userHeader: string;
  isExternal: boolean;
  internalOnly: boolean;
}

function checkServer(
  { authKind, authHeader, userHeader, isExternal, internalOnly }: ServerRules,
  ctx: z.RefinementCtx
): void {
  if (authKind === "header" && !authHeader)
    ctx.addIssue({ code: "custom", path: ["authHeader"], message: "Sarlavha nomini kiriting" });
  if (authKind === "header" && userHeader && userHeader.toLowerCase() === authHeader.toLowerCase())
    ctx.addIssue({ code: "custom", path: ["userHeader"], message: "Bu sarlavhada kalit yuboriladi" });
  // Internal agents call nothing outside, so nobody could use such a system
  if (isExternal && internalOnly)
    ctx.addIssue({ code: "custom", path: ["internalOnly"], message: "Tashqi tizimga bu cheklov qo'yilmaydi" });
}

export const toolServerCreateSchema = z
  .object({ ...serverDetails, kind: z.enum(TOOL_SERVER_KINDS), secret: secretSchema })
  .superRefine((server, ctx) => {
    checkServer(server, ctx);
    if (server.kind === "mcp" && server.baseUrls.length > 1)
      ctx.addIssue({ code: "custom", path: ["baseUrls"], message: "MCP serverning manzili bitta bo'ladi" });
    if (server.authKind !== "none" && !server.secret)
      ctx.addIssue({ code: "custom", path: ["secret"], message: "Kalitni kiriting" });
  });

/** The kind never changes after creation. */
export const toolServerUpdateSchema = z
  .object({
    id: idSchema,
    ...serverDetails,
    /** Omitted keeps the saved one */
    secret: secretSchema.optional()
  })
  .superRefine(checkServer);

export const TOOL_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type ToolMethod = (typeof TOOL_METHODS)[number];

export const methodHasBody = (method: ToolMethod): boolean => method !== "GET" && method !== "DELETE";

/** What a method says of its effect by itself; null for POST, which searches in some systems and changes in others. */
export function accessOfMethod(method: ToolMethod): ToolAccess | null {
  if (method === "POST") return null;
  return method === "GET" ? "READ" : "WRITE";
}
export const TOOL_PARAM_PLACES = ["path", "query", "body"] as const;
export const TOOL_PARAM_TYPES = ["string", "integer", "number", "boolean"] as const;
export type ToolParamType = (typeof TOOL_PARAM_TYPES)[number];
export const TOOL_PARAMS_MAX = 20;

const paramSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nomini kiriting")
    .max(64, "Ko'pi bilan 64 ta belgi")
    .regex(/^[A-Za-z_][A-Za-z0-9_.-]*$/, "Lotin harflari, raqam va _ . - belgilari"),
  place: z.enum(TOOL_PARAM_PLACES),
  type: z.enum(TOOL_PARAM_TYPES),
  /** For the model: what to put there */
  description: z.string().trim().min(1, "Nima yozilishini tushuntiring").max(500, "Ko'pi bilan 500 ta belgi"),
  required: z.boolean()
});

/** "https://…/citizens/{pin}/licenses" → ["pin"] */
export const placeholdersOf = (url: string): string[] =>
  [...url.matchAll(/\{([^{}]*)\}/g)].map(([, name = ""]) => name);

export const toolRequestSchema = z
  .object({
    method: z.enum(TOOL_METHODS),
    /** Whole, with "{name}" where a parameter goes. The system must have its domain */
    url: z
      .string()
      .trim()
      .max(1000, "Ko'pi bilan 1000 ta belgi")
      .regex(
        /^https?:\/\/[^\s?#\\@/{}]+(?:\/[^\s?#\\]*)?$/i,
        "To'liq manzilni kiriting: https://tizim.example.uz/licenses/{number}"
      )
      .refine((url) => z.url().safeParse(url).success, "Manzil noto'g'ri")
      .refine((url) => !url.split("/").some((part) => part === "." || part === ".."), "Manzilda . va .. bo'lmasin"),
    params: z.array(paramSchema).max(TOOL_PARAMS_MAX, `Ko'pi bilan ${TOOL_PARAMS_MAX} ta parametr`)
  })
  .superRefine(({ method, url, params }, ctx) => {
    const issue = (at: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path: at, message });
    const placeholders = placeholdersOf(url);
    for (const [index, { name, place, required }] of params.entries()) {
      if (params.findIndex((param) => param.name === name) < index)
        issue(["params", index, "name"], "Nom takrorlangan");
      if (place === "path" && !placeholders.includes(name)) issue(["params", index, "name"], `Manzilda {${name}} yo'q`);
      if (place === "path" && !required) issue(["params", index, "required"], "Manzildagi parametr majburiy");
      if (place === "body" && !methodHasBody(method))
        issue(["params", index, "place"], `${method} so'rovida tana bo'lmaydi`);
    }
    const missing = placeholders.filter(
      (name) => !params.some((param) => param.place === "path" && param.name === name)
    );
    if (missing.length > 0) issue(["url"], `Parametrlarda yo'q: ${missing.map((name) => `{${name}}`).join(", ")}`);
  });
export type ToolRequest = z.output<typeof toolRequestSchema>;

const restTool = {
  /** The name the model calls it by */
  name: z
    .string()
    .trim()
    .min(1, "Nomini kiriting")
    .max(64, "Ko'pi bilan 64 ta belgi")
    .regex(/^[a-z][a-z0-9_]*$/, "Kichik lotin harflari, raqam va _ belgisi. Namuna: find_license"),
  /** The name for people */
  title: nameSchema,
  /** For the model: it chooses tools by this */
  description: z.string().trim().min(1, "Tavsifni kiriting").max(2000, "Ko'pi bilan 2000 ta belgi"),
  access: z.enum(TOOL_ACCESS),
  request: toolRequestSchema
};

function checkAccess({ access, request }: { access: ToolAccess; request: ToolRequest }, ctx: z.RefinementCtx): void {
  const expected = accessOfMethod(request.method);
  if (expected !== null && access !== expected)
    ctx.addIssue({ code: "custom", path: ["access"], message: `${request.method} so'roviga to'g'ri kelmaydi` });
}

export const toolCreateSchema = z.object({ serverId: idSchema, ...restTool }).superRefine(checkAccess);
export const toolUpdateSchema = z.object({ id: idSchema, ...restTool }).superRefine(checkAccess);

export const toolAccessSchema = z.object({ ids: z.array(idSchema).min(1).max(500), access: z.enum(TOOL_ACCESS) });

/** Personal: the answer depends on whose key or name it is asked with. */
export const toolPersonalSchema = z.object({ ids: z.array(idSchema).min(1).max(500), isPersonal: z.boolean() });

export const toolRunSchema = z.object({ id: idSchema, input: z.record(z.string(), z.unknown()) });

/** What came of one call, for whoever tries it. */
export type ToolRunResult = { ok: boolean; output: string; ms: number };
