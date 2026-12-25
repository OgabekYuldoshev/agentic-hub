import { type ReactNode, useCallback } from "react";
import { type PermissionCheck, satisfies } from "@agentic-hub/contracts";
import { useSuspenseQuery } from "@tanstack/react-query";

import { type ApiOutputs, trpc } from "@/shared/api";

export type SessionUser = ApiOutputs["profile"]["me"];

/** The current user. The session cookie is HttpOnly, so asking the server is the only way to know. */
export const sessionQuery = () => trpc.profile.me.queryOptions();

/** UI gating only: the server checks every permission itself. */
export function hasPermission(user: SessionUser, check: PermissionCheck): boolean {
  return satisfies(new Set(user.permissions), check);
}

/** Use only under `requireAuth`, whose loader has the user ready. */
export function useSessionUser(): SessionUser {
  return useSuspenseQuery(sessionQuery()).data;
}

/** `can("USER_CREATE")` for the current user. */
export function useCan() {
  const user = useSessionUser();
  return useCallback((check: PermissionCheck) => hasPermission(user, check), [user]);
}

/** Renders `children` only when the current user holds the permission(s). */
export function Can({ permission, children }: { permission: PermissionCheck; children: ReactNode }) {
  return useCan()(permission) ? children : null;
}
