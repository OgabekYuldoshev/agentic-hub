import { idSchema } from "@agentic-hub/contracts";
import { Hono } from "hono";

import type { Actor } from "../../core/actor.ts";
import { AppError } from "../../core/errors.ts";

export interface Download {
  file: { name: string; mimeType: string; size: number };
  body: ReadableStream;
}

interface Dependencies {
  /** By the first part of the path: `files` → `GET /files/:id`. Each checks the rights itself */
  sources: Record<string, (actor: Actor, id: string) => Promise<Download>>;
  authenticate: (headers: Headers) => Promise<Actor | null>;
}

const fileNameOf = (name: string) =>
  encodeURIComponent(name).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);

/** Plain GETs, so browsers can load a file by its address. */
export function createDownloadRoutes({ sources, authenticate }: Dependencies) {
  const routes = new Hono();
  for (const [path, open] of Object.entries(sources)) {
    routes.get(`/${path}/:id`, async (c) => {
      const actor = await authenticate(c.req.raw.headers);
      if (!actor) throw new AppError("UNAUTHENTICATED");
      const id = idSchema.safeParse(c.req.param("id"));
      if (!id.success) throw new AppError("NOT_FOUND");
      const { file, body } = await open(actor, id.data);
      // Always a download: an uploaded HTML or SVG must never run on this origin
      return c.body(body, 200, {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.size),
        "Content-Disposition": `attachment; filename*=UTF-8''${fileNameOf(file.name)}`,
        "Cache-Control": "private, no-store"
      });
    });
  }
  return routes;
}
