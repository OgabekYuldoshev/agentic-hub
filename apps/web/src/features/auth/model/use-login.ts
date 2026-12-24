import { useNavigate, useSearchParams } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { sessionQuery } from "@/entities/session";

import { ROUTES } from "@/shared/config/routes.ts";
import { getSafeRedirect } from "@/shared/lib";

import { authClient } from "./auth-client.ts";

export function useLogin() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  return useMutation({
    meta: { silentError: true },
    mutationFn: async (credentials: { username: string; password: string }) => {
      const { error } = await authClient.signIn.username(credentials);
      if (error) throw new Error(error.message || "Server bilan bog'lanib bo'lmadi");
      // Nothing of a previous user may stay
      queryClient.clear();
      await queryClient.fetchQuery(sessionQuery());
    },
    onSuccess: () => navigate(getSafeRedirect(params.get("returnTo"), ROUTES.home), { replace: true })
  });
}
