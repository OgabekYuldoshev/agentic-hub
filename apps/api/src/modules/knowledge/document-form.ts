import { idSchema } from "@agentic-hub/contracts";
import { z } from "zod";

import { fileForm } from "../files/file-form.ts";

/** Form data with the `knowledgeBaseId` and the `file` to put there. */
export const documentForm: z.ZodType<{ knowledgeBaseId: string; file: File }, FormData> = z
  .instanceof(FormData)
  .transform((form, ctx) => {
    const id = idSchema.safeParse(form.get("knowledgeBaseId"));
    const file = fileForm.safeParse(form);
    if (id.success && file.success) return { knowledgeBaseId: id.data, file: file.data };
    ctx.addIssue({ code: "custom", message: id.success ? "Fayl tanlanmagan" : "Bilim bazasi ko'rsatilmagan" });
    return z.NEVER;
  });
