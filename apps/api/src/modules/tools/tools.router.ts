import {
  idSchema,
  toolAccessSchema,
  toolCreateSchema,
  toolPersonalSchema,
  toolRunSchema,
  toolServerCreateSchema,
  toolServerUpdateSchema,
  toolUpdateSchema
} from "@agentic-hub/contracts";
import { z } from "zod";

import { permitted, router } from "../../trpc/init.ts";

const byId = z.object({ id: idSchema });

export const toolsRouter = router({
  /** The systems tools belong to. */
  servers: router({
    list: permitted("TOOL_READ").query(({ ctx }) => ctx.services.tools.listServers()),
    get: permitted("TOOL_READ")
      .input(byId)
      .query(({ ctx, input }) => ctx.services.tools.getServer(input.id)),
    create: permitted("TOOL_MANAGE")
      .input(toolServerCreateSchema)
      .mutation(({ ctx, input }) => ctx.services.tools.createServer(ctx.actor, input)),
    update: permitted("TOOL_MANAGE")
      .input(toolServerUpdateSchema)
      .mutation(({ ctx, input }) => ctx.services.tools.updateServer(ctx.actor, input)),
    remove: permitted("TOOL_MANAGE")
      .input(byId)
      .mutation(({ ctx, input }) => ctx.services.tools.removeServer(ctx.actor, input.id)),
    /** Reads the tools of an MCP server anew. Also proves that the address and the key work. */
    sync: permitted("TOOL_MANAGE")
      .input(byId)
      .mutation(({ ctx, input }) => ctx.services.tools.syncServer(ctx.actor, input.id))
  }),
  list: permitted("TOOL_READ")
    .input(z.object({ serverId: idSchema }))
    .query(({ ctx, input }) => ctx.services.tools.listTools(input.serverId)),
  options: permitted("TOOL_READ").query(({ ctx }) => ctx.services.tools.options()),
  create: permitted("TOOL_MANAGE")
    .input(toolCreateSchema)
    .mutation(({ ctx, input }) => ctx.services.tools.createTool(ctx.actor, input)),
  update: permitted("TOOL_MANAGE")
    .input(toolUpdateSchema)
    .mutation(({ ctx, input }) => ctx.services.tools.updateTool(ctx.actor, input)),
  setAccess: permitted("TOOL_MANAGE")
    .input(toolAccessSchema)
    .mutation(({ ctx, input }) => ctx.services.tools.setAccess(ctx.actor, input)),
  setPersonal: permitted("TOOL_MANAGE")
    .input(toolPersonalSchema)
    .mutation(({ ctx, input }) => ctx.services.tools.setPersonal(ctx.actor, input)),
  remove: permitted("TOOL_MANAGE")
    .input(byId)
    .mutation(({ ctx, input }) => ctx.services.tools.removeTool(ctx.actor, input.id)),
  /** Calls the real system. */
  run: permitted("TOOL_MANAGE")
    .input(toolRunSchema)
    .mutation(({ ctx, input, signal }) => ctx.services.toolRunner.run(input.id, input.input, signal))
});
