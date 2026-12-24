import type { Database } from "@adliya/db";

import type { Env } from "./core/env.ts";
import type { FileStorage } from "./core/storage.ts";
import { createFilesService, type FilesService } from "./modules/files/files.service.ts";
import { createProfileService, type ProfileService } from "./modules/profile/profile.service.ts";
import { createRolesService, type RolesService } from "./modules/roles/roles.service.ts";
import { createUsersService, type UsersService } from "./modules/users/users.service.ts";

export interface Services {
  users: UsersService;
  roles: RolesService;
  profile: ProfileService;
  files: FilesService;
}

/** Where modules are wired together. */
export function createServices(db: Database, storage: FileStorage, env: Pick<Env, "ADMIN_USERNAME">): Services {
  const users = createUsersService(db, { bootstrapAdmin: env.ADMIN_USERNAME });
  return {
    users,
    roles: createRolesService(db),
    profile: createProfileService(db, users),
    files: createFilesService(db, storage)
  };
}
