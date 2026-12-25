import { agentsRouter } from "../modules/agents/agents.router.ts";
import { aiRouter } from "../modules/ai/ai.router.ts";
import { filesRouter } from "../modules/files/files.router.ts";
import { integrationsRouter } from "../modules/integrations/integrations.router.ts";
import { knowledgeRouter } from "../modules/knowledge/knowledge.router.ts";
import { overviewRouter } from "../modules/overview/overview.router.ts";
import { profileRouter } from "../modules/profile/profile.router.ts";
import { rolesRouter } from "../modules/roles/roles.router.ts";
import { toolsRouter } from "../modules/tools/tools.router.ts";
import { usersRouter } from "../modules/users/users.router.ts";
import { router } from "./init.ts";

/** One line per module. The web app imports only the type of this. */
export const appRouter = router({
  overview: overviewRouter,
  profile: profileRouter,
  users: usersRouter,
  roles: rolesRouter,
  files: filesRouter,
  ai: aiRouter,
  agents: agentsRouter,
  knowledge: knowledgeRouter,
  tools: toolsRouter,
  integrations: integrationsRouter
});

export type AppRouter = typeof appRouter;
