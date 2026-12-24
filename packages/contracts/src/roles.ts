import { z } from "zod";

import { idSchema, optionalText, pageSchema, sortSchema } from "./common.ts";
import { permissionSchema } from "./permissions.ts";

export const roleCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z][A-Z0-9_]{1,99}$/, "2–100 ta belgi: bosh lotin harfi bilan boshlanadi, faqat A–Z, 0–9, _");

const details = {
  name: z.string().trim().min(1, "Nomini kiriting").max(200, "Ko'pi bilan 200 ta belgi"),
  description: optionalText(500)
};

export const roleCreateSchema = z.object({
  code: roleCodeSchema,
  ...details,
  /** Needs ROLE_ASSIGN_PERMISSIONS when not empty */
  permissions: z.array(permissionSchema).default([])
});

/** The code never changes after creation. */
export const roleUpdateSchema = z.object({ id: idSchema, ...details });
export const rolePermissionsSchema = z.object({ id: idSchema, permissions: z.array(permissionSchema) });

export const roleListSchema = pageSchema.extend({
  search: z.string().trim().max(100).optional(),
  sort: sortSchema(["name", "code", "createdAt"]).optional()
});

export type RoleListInput = z.input<typeof roleListSchema>;
