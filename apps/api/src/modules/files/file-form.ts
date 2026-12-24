import { z } from "zod";

/** Form data with a `file` field → the file. */
export const fileForm: z.ZodType<File, FormData> = z.instanceof(FormData).transform((form, ctx) => {
  const file = form.get("file");
  if (file instanceof File) return file;
  ctx.addIssue({ code: "custom", message: "Fayl tanlanmagan" });
  return z.NEVER;
});
