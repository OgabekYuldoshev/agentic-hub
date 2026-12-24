import type { Database } from "@adliya/db";

import type { Env } from "./core/env.ts";
import { createSecretBox } from "./core/secret-box.ts";
import type { FileStorage } from "./core/storage.ts";
import { type AgentsService, createAgentsService } from "./modules/agents/agents.service.ts";
import { type AiModelsService, createAiModelsService } from "./modules/ai/ai-models.service.ts";
import { type AiProvidersService, createAiProvidersService } from "./modules/ai/ai-providers.service.ts";
import { createFilesService, type FilesService } from "./modules/files/files.service.ts";
import { createProfileService, type ProfileService } from "./modules/profile/profile.service.ts";
import { createRolesService, type RolesService } from "./modules/roles/roles.service.ts";
import { createUsersService, type UsersService } from "./modules/users/users.service.ts";

export interface Services {
  users: UsersService;
  roles: RolesService;
  profile: ProfileService;
  files: FilesService;
  aiProviders: AiProvidersService;
  aiModels: AiModelsService;
  agents: AgentsService;
}

/** Where modules are wired together. */
export function createServices(
  db: Database,
  storage: FileStorage,
  env: Pick<Env, "ADMIN_EMAIL" | "AI_KEYS_SECRET">
): Services {
  const users = createUsersService(db, { bootstrapAdmin: env.ADMIN_EMAIL });
  const secrets = createSecretBox(env.AI_KEYS_SECRET);
  const aiModels = createAiModelsService(db, secrets);
  return {
    users,
    roles: createRolesService(db),
    profile: createProfileService(db, users),
    files: createFilesService(db, storage),
    aiProviders: createAiProvidersService(db, secrets),
    aiModels,
    agents: createAgentsService(db, aiModels)
  };
}
