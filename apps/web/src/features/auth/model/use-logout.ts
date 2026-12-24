import { useMutation } from "@tanstack/react-query";

import { ROUTES } from "@/shared/config/routes.ts";

import { authClient } from "./auth-client.ts";

export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message || "Server bilan bog'lanib bo'lmadi");
    },
    // A full page load, so nothing of this user stays in memory
    onSuccess: () => window.location.replace(ROUTES.login)
  });
}
