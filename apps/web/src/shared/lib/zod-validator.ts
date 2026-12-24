import type { z } from "zod";

/** Mantine form validation by the very schema the API checks: the first message of each field. */
export function zodValidator<T extends z.ZodType>(schema: T) {
  return (values: unknown): Record<string, string> => {
    const result = schema.safeParse(values);
    if (result.success) return {};
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) errors[issue.path.join(".")] ??= issue.message;
    return errors;
  };
}
