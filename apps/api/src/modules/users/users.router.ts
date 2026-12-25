import {
  idSchema,
  userCreateSchema,
  userListSchema,
  userPasswordSchema,
  userRolesSchema,
  userUpdateSchema
} from "@agentic-hub/contracts";
import { z } from "zod";

import { permitted, router } from "../../trpc/init.ts";

const byId = z.object({ id: idSchema });

export const usersRouter = router({
  list: permitted("USER_READ")
    .input(userListSchema)
    .query(({ ctx, input }) => ctx.services.users.list(input)),
  get: permitted("USER_READ")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.users.get(input.id)),
  create: permitted("USER_CREATE")
    .input(userCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.users.create(ctx.actor, input)),
  update: permitted("USER_UPDATE")
    .input(userUpdateSchema)
    .mutation(({ ctx, input }) => ctx.services.users.update(ctx.actor, input)),
  setRoles: permitted("ROLE_USER_MANAGE")
    .input(userRolesSchema)
    .mutation(({ ctx, input }) => ctx.services.users.setRoles(ctx.actor, input.id, input.roleIds)),
  setBlocked: permitted("USER_UPDATE")
    .input(byId.extend({ blocked: z.boolean() }))
    .mutation(({ ctx, input }) => ctx.services.users.setBlocked(ctx.actor, input.id, input.blocked)),
  resetPassword: permitted("USER_UPDATE")
    .input(userPasswordSchema)
    .mutation(({ ctx, input }) => ctx.services.users.resetPassword(ctx.actor, input.id, input.password)),
  remove: permitted("USER_DELETE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.users.remove(ctx.actor, input.id))
});
