import { methodHasBody, type ToolParamType, type ToolRequest } from "@agentic-hub/contracts";
import { z } from "zod";

import { AppError } from "../../core/errors.ts";
import { strictFetch } from "../../core/outgoing.ts";
import { type ServerAccess, ToolFailure } from "./server-access.ts";

const TIMEOUT_MS = 30_000;
/** Far more than a model can read; an endless answer must not fill the memory */
const BODY_MAX_BYTES = 1024 * 1024;
const ERROR_MAX_CHARS = 500;

const TYPES: Record<ToolParamType, z.ZodType<string | number | boolean>> = {
  string: z.string(),
  integer: z.number().int(),
  number: z.number(),
  boolean: z.boolean()
};

/** The arguments as the model is told of them. */
export function inputSchemaOf({ params }: ToolRequest): Record<string, unknown> {
  return {
    type: "object",
    properties: Object.fromEntries(params.map(({ name, type, description }) => [name, { type, description }])),
    required: params.filter(({ required }) => required).map(({ name }) => name),
    additionalProperties: false
  };
}

/** Models do not always keep to the schema, and nobody but us would notice. */
function checkedInput({ params }: ToolRequest, input: Record<string, unknown>) {
  const shape = params.map(
    ({ name, type, required }) => [name, required ? TYPES[type] : TYPES[type].nullish()] as const
  );
  const result = z.strictObject(Object.fromEntries(shape)).safeParse(input);
  if (!result.success) throw new ToolFailure(`Noto'g'ri parametrlar:\n${z.prettifyError(result.error)}`);
  return result.data;
}

function pathPart(name: string, value: string): string {
  // `encodeURIComponent` leaves dots alone, and ".." would lead to another part of the API
  if (value === "" || value === "." || value === "..") throw new ToolFailure(`${name}: noto'g'ri qiymat`);
  return encodeURIComponent(value);
}

async function readText(response: Response): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    text += decoder.decode(chunk, { stream: true });
    // Leaving the loop cancels the rest
    if (size > BODY_MAX_BYTES) break;
  }
  return text + decoder.decode();
}

export async function callRestTool(
  { baseUrls, headers }: ServerAccess,
  request: ToolRequest,
  input: Record<string, unknown>,
  signal: AbortSignal | undefined
): Promise<string> {
  const values = checkedInput(request, input);
  const given = request.params.flatMap(({ name, place }) => {
    const value = values[name];
    return value === undefined || value === null ? [] : [{ name, place, value }];
  });
  const at = (wanted: string) => given.filter(({ place }) => place === wanted);

  const parts = new Map(at("path").map(({ name, value }) => [name, pathPart(name, String(value))]));
  const url = request.url.replace(/\{([^{}]*)\}/g, (_, name: string) => parts.get(name) ?? "");
  // Saving a tool checks it as well, but this is where the key leaves
  if (!baseUrls.includes(new URL(url).origin)) throw new AppError("TOOL_ADDRESS_UNKNOWN");
  const query = new URLSearchParams(at("query").map(({ name, value }) => [name, String(value)])).toString();
  const hasBody = methodHasBody(request.method);
  const timeout = AbortSignal.timeout(TIMEOUT_MS);

  const response = await strictFetch(`${url}${query && `?${query}`}`, {
    method: request.method,
    headers: {
      accept: "application/json, text/*;q=0.9",
      ...headers,
      ...(hasBody && { "content-type": "application/json" })
    },
    body: hasBody ? JSON.stringify(Object.fromEntries(at("body").map(({ name, value }) => [name, value]))) : undefined,
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  const type = response.headers.get("content-type") ?? "";
  if (response.ok && type && !/json|text|xml/i.test(type)) {
    await response.body?.cancel();
    throw new ToolFailure(`tizim matn emas, fayl qaytardi (${type})`);
  }
  const text = await readText(response);
  if (!response.ok) throw new ToolFailure(`tizim ${response.status} qaytardi: ${text.slice(0, ERROR_MAX_CHARS)}`);
  return text;
}
