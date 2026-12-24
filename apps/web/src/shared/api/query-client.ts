import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { getErrorMessage, hasErrorCode, isClientError } from "./api-error.ts";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** Skip the global error toast: the caller shows the error itself (form fields, inline alert). */
      silentError?: boolean;
    };
  }
}

let sessionLost: () => void = () => undefined;

/** Called when any request finds the session gone (expired, blocked, signed out elsewhere). */
export function onSessionLost(handler: () => void) {
  sessionLost = handler;
}

function checkSession(error: unknown) {
  if (hasErrorCode(error, "UNAUTHENTICATED")) sessionLost();
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: checkSession }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      checkSession(error);
      // Longer than a success: a failure is read, not glanced at
      if (!mutation.meta?.silentError) toast.error("Xatolik", { description: getErrorMessage(error), duration: 8000 });
    }
  }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: (failures, error) => failures < 1 && !isClientError(error),
      refetchOnWindowFocus: false
    }
  }
});
