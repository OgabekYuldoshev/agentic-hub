import { router, signedIn } from "../../trpc/init.ts";

export const overviewRouter = router({
  /** Everybody has a home page; each sees only what they have the right to. */
  get: signedIn.query(({ ctx }) => ctx.services.overview.get(ctx.actor))
});
