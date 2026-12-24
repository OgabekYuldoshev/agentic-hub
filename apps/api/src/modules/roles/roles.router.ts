import { idSchema, roleCreateSchema, roleListSchema, rolePermissionsSchema, roleUpdateSchema } from "@adliya/contracts";
import { z } from "zod";

import { permitted, router } from "../../trpc/init.ts";

const byId = z.object({ id: idSchema });

export const rolesRouter = router({
  list: permitted("ROLE_READ")
    .input(roleListSchema)
    .query(({ ctx, input }) => ctx.services.roles.list(input)),
  get: permitted("ROLE_READ")
    .input(byId)
    .query(({ ctx, input }) => ctx.services.roles.get(input.id)),
  options: permitted({ anyOf: ["ROLE_READ", "ROLE_USER_MANAGE", "AGENT_MANAGE"] }).query(({ ctx }) =>
    ctx.services.roles.options()
  ),
  create: permitted("ROLE_CREATE")
    .input(roleCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.roles.create(ctx.actor, input)),
  update: permitted("ROLE_UPDATE")
    .input(roleUpdateSchema)
    .mutation(({ ctx, input }) => ctx.services.roles.update(ctx.actor, input)),
  setPermissions: permitted("ROLE_ASSIGN_PERMISSIONS")
    .input(rolePermissionsSchema)
    .mutation(({ ctx, input }) => ctx.services.roles.setPermissions(ctx.actor, input.id, input.permissions)),
  remove: permitted("ROLE_DELETE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.roles.remove(ctx.actor, input.id))
});
