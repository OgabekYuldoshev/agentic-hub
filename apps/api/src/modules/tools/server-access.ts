import type { schema } from "@agentic-hub/db";

import { AppError } from "../../core/errors.ts";
import type { SecretBox } from "../../core/secret-box.ts";

type ServerRow = typeof schema.toolServers.$inferSelect;

/** Everything needed to call a system, with the key in the clear: never return it from a service. */
export interface ServerAccess {
  id: string;
  /** The key goes to these only */
  baseUrls: string[];
  headers: Record<string, string>;
}

/** `userId`: whose question it is, when an integration has named the user. */
export function accessOf(secrets: SecretBox, server: ServerRow, userId?: string | null): ServerAccess {
  const { id, baseUrls, authKind, authHeader, secretSealed, userHeader } = server;
  const user: Record<string, string> = userHeader && userId ? { [userHeader]: userId } : {};
  if (authKind === "none") return { id, baseUrls, headers: user };
  const secret = secretSealed && secrets.open(secretSealed, id);
  if (!secret) throw new AppError("TOOL_SECRET_UNREADABLE");
  return {
    id,
    baseUrls,
    headers: {
      ...user,
      ...(authKind === "bearer" ? { authorization: `Bearer ${secret}` } : { [authHeader ?? "x-api-key"]: secret })
    }
  };
}

/** A failure the model is told of too, so that it can correct itself or say what went wrong. */
export class ToolFailure extends Error {
  override name = "ToolFailure";
}

/** What went wrong with a system, for people and models. Unknown errors keep their words to themselves. */
export function describeToolFailure(error: unknown): string {
  if (error instanceof ToolFailure || error instanceof AppError) return error.message;
  if (!(error instanceof Error)) return "kutilmagan xatolik";
  if (error.name === "TimeoutError" || /timed? ?out/i.test(error.message))
    return "tizim belgilangan vaqtda javob bermadi";
  const { statusCode } = error as { statusCode?: unknown };
  if (statusCode === 401 || statusCode === 403) return `kalit noto'g'ri yoki ruxsati yo'q (${statusCode})`;
  if (typeof statusCode === "number") return `tizim xatolik qaytardi (${statusCode})`;
  if (error instanceof TypeError) return "tizimga ulanib bo'lmadi";
  return "tizim tushunarsiz javob qaytardi";
}
