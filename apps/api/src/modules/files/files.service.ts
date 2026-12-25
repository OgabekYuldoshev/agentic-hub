import { randomUUID } from "node:crypto";
import { MAX_FILE_SIZE } from "@agentic-hub/contracts";
import { type Database, schema } from "@agentic-hub/db";
import { eq } from "drizzle-orm";

import type { Actor } from "../../core/actor.ts";
import { AppError } from "../../core/errors.ts";
import type { FileStorage } from "../../core/storage.ts";

const { files } = schema;

export interface FileView {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
  createdAt: Date;
}

export function createFilesService(db: Database, storage: FileStorage) {
  async function find(actor: Actor, id: string, permission: "FILE_READ" | "FILE_DELETE") {
    const [file] = await db.select().from(files).where(eq(files.id, id));
    // The same answer for "none" and "not yours": ids cannot be probed
    if (!file || (file.ownerId !== actor.id && !actor.permissions.has(permission))) throw new AppError("NOT_FOUND");
    return file;
  }

  return {
    async upload(actor: Actor, file: File): Promise<FileView> {
      if (file.size === 0) throw new AppError("FILE_INVALID");
      if (file.size > MAX_FILE_SIZE) throw new AppError("FILE_TOO_LARGE");
      const id = randomUUID();
      const storageKey = `files/${new Date().toISOString().slice(0, 7)}/${id}`;
      const mimeType = file.type || "application/octet-stream";
      await storage.put(storageKey, new Uint8Array(await file.arrayBuffer()), mimeType);
      try {
        const [row] = await db
          .insert(files)
          .values({
            id,
            storageKey,
            name: file.name.slice(0, 255) || "file",
            mimeType,
            size: file.size,
            ownerId: actor.id
          })
          .returning();
        if (!row) throw new Error("The file was not recorded");
        return { id, name: row.name, mimeType, size: row.size, url: `/api/files/${id}`, createdAt: row.createdAt };
      } catch (error) {
        await storage.remove(storageKey);
        throw error;
      }
    },

    async open(actor: Actor, id: string) {
      const file = await find(actor, id, "FILE_READ");
      const body = await storage.get(file.storageKey);
      if (!body) throw new AppError("NOT_FOUND");
      return { file, body };
    },

    async remove(actor: Actor, id: string): Promise<void> {
      const file = await find(actor, id, "FILE_DELETE");
      await db.delete(files).where(eq(files.id, id));
      await storage.remove(file.storageKey);
    }
  };
}

export type FilesService = ReturnType<typeof createFilesService>;
