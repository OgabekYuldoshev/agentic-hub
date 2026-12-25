import { data, type LoaderFunctionArgs, redirect } from "react-router";
import type { PermissionCheck } from "@agentic-hub/contracts";

import { hasPermission, sessionQuery } from "@/entities/session";

import { hasErrorCode, queryClient } from "@/shared/api";
import { loginPath, ROUTES } from "@/shared/config/routes.ts";

/** The current user (cached), or `null` when nobody is signed in. */
async function getSessionUser() {
  try {
    return await queryClient.ensureQueryData(sessionQuery());
  } catch (error) {
    if (hasErrorCode(error, "UNAUTHENTICATED")) return null;
    throw error;
  }
}

export async function requireAuth({ request }: LoaderFunctionArgs) {
  if (await getSessionUser()) return null;
  const { pathname, search } = new URL(request.url);
  throw redirect(loginPath(pathname + search));
}

export async function requireGuest() {
  if (await getSessionUser()) throw redirect(ROUTES.home);
  return null;
}

/**
 * For a child of the `requireAuth` route. Loaders run in parallel, so a missing session is left to the parent's
 * redirect; a missing permission answers 403 for the route error page.
 */
export function requirePermission(check: PermissionCheck) {
  return async () => {
    const user = await getSessionUser();
    if (user && !hasPermission(user, check)) throw data(null, { status: 403 });
    return null;
  };
}
