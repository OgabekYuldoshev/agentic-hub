import type { AppRouter } from "@agentic-hub/api/router";
import type { AppErrorCode } from "@agentic-hub/contracts";
import { TRPCClientError } from "@trpc/client";

function isApiError(error: unknown): error is TRPCClientError<AppRouter> {
  return error instanceof TRPCClientError;
}

export function hasErrorCode(error: unknown, code: AppErrorCode): boolean {
  return isApiError(error) && error.data?.appCode === code;
}

/** An answer from the server that a retry cannot change (401, 403, 404, validation). */
export function isClientError(error: unknown): boolean {
  const status = isApiError(error) ? error.data?.httpStatus : undefined;
  return status !== undefined && status < 500;
}

export function getErrorMessage(error: unknown): string {
  // Without `data` the server never answered: the message is the browser's own ("Failed to fetch")
  if (isApiError(error)) return error.data ? error.message : "Server bilan bog'lanib bo'lmadi";
  return error instanceof Error ? error.message : "Kutilmagan xatolik yuz berdi";
}

/** Server-side messages by form field, for Mantine's `form.setErrors`. */
export function getFieldErrors(error: unknown): Record<string, string> {
  return (isApiError(error) && error.data?.fieldErrors) || {};
}
