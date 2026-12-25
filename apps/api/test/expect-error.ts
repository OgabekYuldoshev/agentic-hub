import type { AppErrorCode } from "@agentic-hub/contracts";
import { TRPCClientError } from "@trpc/client";
import { expect } from "vitest";

import type { AppRouter } from "../src/trpc/router.ts";

export async function expectError(promise: Promise<unknown>, code: AppErrorCode) {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason
  );
  expect(error).toBeInstanceOf(TRPCClientError);
  expect((error as TRPCClientError<AppRouter>).data?.appCode).toBe(code);
}
