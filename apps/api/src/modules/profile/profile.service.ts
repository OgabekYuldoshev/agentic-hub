import type { Permission, passwordChangeSchema, profileSchema } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { eq } from "drizzle-orm";
import type { z } from "zod";

import type { Actor } from "../../core/actor.ts";
import { recordAudit } from "../../core/audit.ts";
import { AppError } from "../../core/errors.ts";
import { FailureLimiter } from "../../core/failure-limiter.ts";
import { passwordMatches, revokeSessions, setPassword } from "../auth/credentials.ts";
import { rethrowUserConflict, type UsersService, type UserView } from "../users/users.service.ts";

const { users } = schema;

/** The current user with the permissions in force, so the UI shows only what they may do. */
export interface ProfileView extends UserView {
  permissions: Permission[];
}

export function createProfileService(db: Database, usersService: UsersService) {
  // A stolen session must not become a way to guess the password
  const passwordAttempts = new FailureLimiter(5, 15 * 60_000);

  const get = async (actor: Actor): Promise<ProfileView> => ({
    ...(await usersService.get(actor.id)),
    permissions: [...actor.permissions].sort()
  });

  return {
    get,

    async update(actor: Actor, input: z.output<typeof profileSchema>): Promise<ProfileView> {
      usersService.requireMayChangeEmail(actor.email, input.email);
      await db.update(users).set(input).where(eq(users.id, actor.id)).catch(rethrowUserConflict);
      return get(actor);
    },

    async changePassword(actor: Actor, input: z.output<typeof passwordChangeSchema>): Promise<void> {
      if (passwordAttempts.blocked(actor.id)) throw new AppError("TOO_MANY_ATTEMPTS");
      if (!(await passwordMatches(db, actor.id, input.currentPassword))) {
        passwordAttempts.failed(actor.id);
        throw new AppError("INVALID_CURRENT_PASSWORD", { field: "currentPassword" });
      }
      passwordAttempts.reset(actor.id);
      await db.transaction(async (tx) => {
        await setPassword(tx, actor.id, input.newPassword);
        await revokeSessions(tx, actor.id, actor.sessionId);
        await recordAudit(tx, actor, {
          action: "PASSWORD_CHANGED",
          entity: { type: "User", id: actor.id, label: actor.email }
        });
      });
    }
  };
}

export type ProfileService = ReturnType<typeof createProfileService>;
