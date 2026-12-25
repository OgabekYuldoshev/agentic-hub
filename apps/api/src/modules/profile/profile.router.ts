import { passwordChangeSchema, profileSchema } from "@agentic-hub/contracts";

import { router, signedIn } from "../../trpc/init.ts";

/** What everybody may do with their own account, whatever their role. */
export const profileRouter = router({
  me: signedIn.query(({ ctx }) => ctx.services.profile.get(ctx.actor)),
  update: signedIn.input(profileSchema).mutation(({ ctx, input }) => ctx.services.profile.update(ctx.actor, input)),
  changePassword: signedIn
    .input(passwordChangeSchema)
    .mutation(({ ctx, input }) => ctx.services.profile.changePassword(ctx.actor, input))
});
