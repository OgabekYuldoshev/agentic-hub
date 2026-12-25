import type { Permission } from "@agentic-hub/contracts";

import { AppError } from "./errors.ts";

/** The signed-in user with the rights in force right now (read from the database on every request). */
export interface Actor {
  id: string;
  email: string;
  fullName: string;
  sessionId: string;
  roles: readonly string[];
  permissions: ReadonlySet<Permission>;
  isSuperAdmin: boolean;
}

/** Nobody may give or take away a permission they do not hold themselves. */
export function requireHolds(actor: Actor, codes: Iterable<Permission>): void {
  const missing = [...new Set(codes)].filter((code) => !actor.permissions.has(code)).sort();
  if (missing.length > 0) throw new AppError("MISSING_PERMISSIONS", { detail: missing.join(", ") });
}
