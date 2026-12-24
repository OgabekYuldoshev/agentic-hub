import { z } from "zod";

/** One argument of a tool as an input of a form. Whatever has no input of its own is typed as JSON. */
export interface InputField {
  name: string;
  label: string;
  description?: string;
  kind: "text" | "number" | "boolean" | "choice" | "json";
  choices: string[];
  required: boolean;
}

const propertySchema = z
  .looseObject({
    type: z.unknown(),
    title: z.string().optional().catch(undefined),
    description: z.string().optional().catch(undefined),
    enum: z.array(z.string()).optional().catch(undefined)
  })
  .catch({ type: undefined });

const inputSchema = z.looseObject({
  properties: z.record(z.string(), propertySchema).catch({}),
  required: z.array(z.string()).catch([])
});

function kindOf({ type, enum: choices }: z.output<typeof propertySchema>): InputField["kind"] {
  if (choices) return "choice";
  if (type === "string") return "text";
  if (type === "number" || type === "integer") return "number";
  return type === "boolean" ? "boolean" : "json";
}

/** The arguments a JSON Schema describes. The schema may come from another system, so nothing in it is certain. */
export function fieldsOf(schema: Record<string, unknown>): InputField[] {
  const { properties, required } = inputSchema.parse(schema);
  return Object.entries(properties).map(([name, property]) => ({
    name,
    label: property.title ?? name,
    description: property.description,
    kind: kindOf(property),
    choices: property.enum ?? [],
    required: required.includes(name)
  }));
}

/** What was typed, as arguments: an empty field is left out. Throws on broken JSON, naming the field. */
export function argumentsOf(fields: InputField[], typed: Record<string, string>): Record<string, unknown> {
  const given = fields.flatMap(({ name, kind }) => {
    const text = typed[name]?.trim() ?? "";
    if (text === "") return [];
    if (kind === "text" || kind === "choice") return [[name, text]];
    return [[name, JSON.parse(text)]];
  });
  return Object.fromEntries(given);
}

export function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
