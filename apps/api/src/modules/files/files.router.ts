import { idSchema } from "@agentic-hub/contracts";
import { z } from "zod";

import { permitted, router, signedIn } from "../../trpc/init.ts";
import { fileForm } from "./file-form.ts";

/** Uploads are `multipart/form-data` with one `file` field; downloads go through `GET /api/files/:id`. */
export const filesRouter = router({
  upload: permitted("FILE_UPLOAD")
    .input(fileForm)
    .mutation(({ ctx, input }) => ctx.services.files.upload(ctx.actor, input)),
  remove: signedIn
    .input(z.object({ id: idSchema }))
    .mutation(({ ctx, input }) => ctx.services.files.remove(ctx.actor, input.id))
});
