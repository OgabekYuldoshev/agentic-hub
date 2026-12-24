import { idSchema } from "@adliya/contracts";
import { Hono } from "hono";

import type { Actor } from "../../core/actor.ts";
import { AppError } from "../../core/errors.ts";
import type { FilesService } from "./files.service.ts";

interface Dependencies {
  files: FilesService;
  authenticate: (headers: Headers) => Promise<Actor | null>;
}

/** A plain GET, so browsers can load a file by its address. */
export function createFileRoutes({ files, authenticate }: Dependencies) {
  const requireActor = async (headers: Headers) => {
    const actor = await authenticate(headers);
    if (!actor) throw new AppError("UNAUTHENTICATED");
    return actor;
  };
  const requireId = (id: string) => {
    if (!idSchema.safeParse(id).success) throw new AppError("NOT_FOUND");
    return id;
  };

  return new Hono().get("/files/:id", async (c) => {
    const actor = await requireActor(c.req.raw.headers);
    const { file, body } = await files.open(actor, requireId(c.req.param("id")));
    // Always a download: an uploaded HTML or SVG must never run on this origin
    return c.body(body, 200, {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "Cache-Control": "private, no-store"
    });
  });
}
