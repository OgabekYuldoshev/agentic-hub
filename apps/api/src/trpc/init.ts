import { type PermissionCheck, satisfies } from "@agentic-hub/contracts";
import { initTRPC } from "@trpc/server";
import { ZodError, z } from "zod";

import type { Actor } from "../core/actor.ts";
import { AppError } from "../core/errors.ts";
import type { Services } from "../services.ts";

export interface TrpcContext {
  actor: Actor | null;
  services: Services;
}

/** First message per top-level input field, ready for a form. */
function fieldErrorsOf(cause: unknown): Record<string, string> {
  if (!(cause instanceof ZodError)) return {};
  const { fieldErrors } = z.flattenError(cause as ZodError<Record<string, unknown>>);
  return Object.fromEntries(
    Object.entries(fieldErrors).flatMap(([field, messages]) => (messages?.[0] ? [[field, messages[0]]] : []))
  );
}

const t = initTRPC.context<TrpcContext>().create({
  errorFormatter({ shape, error }) {
    const appError = error instanceof AppError ? error : null;
    const fieldErrors = appError?.field ? { [appError.field]: appError.message } : fieldErrorsOf(error.cause);
    const unexpected = error.code === "INTERNAL_SERVER_ERROR";
    const invalid = error.cause instanceof ZodError;
    let message = shape.message;
    // Details of a crash (SQL, paths) stay in the log
    if (unexpected) message = "Kutilmagan xatolik yuz berdi";
    else if (invalid) message = "Kiritilgan ma'lumotlarni tekshiring";
    const { stack: _, ...data } = shape.data;
    return { ...shape, message, data: { ...data, appCode: appError?.appCode ?? null, fieldErrors } };
  }
});

export const router = t.router;

/** Any signed-in, active user. */
export const signedIn = t.procedure.use(({ ctx, next }) => {
  if (!ctx.actor) throw new AppError("UNAUTHENTICATED");
  return next({ ctx: { actor: ctx.actor } });
});

/** `permitted("USER_READ")`: the base of every procedure that needs a permission. */
export const permitted = (check: PermissionCheck) =>
  signedIn.use(({ ctx, next }) => {
    if (!satisfies(ctx.actor.permissions, check)) throw new AppError("ACCESS_DENIED");
    return next();
  });
