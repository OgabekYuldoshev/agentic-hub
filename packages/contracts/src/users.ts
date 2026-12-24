import { z } from "zod";

import { idSchema, pageSchema, sortSchema } from "./common.ts";

export const USER_STATUSES = ["ACTIVE", "BLOCKED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 100;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Kamida ${PASSWORD_MIN} ta belgi`)
  .max(PASSWORD_MAX, `Ko'pi bilan ${PASSWORD_MAX} ta belgi`);

const fullNameSchema = z.string().trim().min(1, "F.I.Sh. ni kiriting").max(255, "Ko'pi bilan 255 ta belgi");

/** What a user signs in with. */
const emailSchema = z.email("Elektron pochta noto'g'ri").max(255, "Ko'pi bilan 255 ta belgi").toLowerCase();

export const profileSchema = z.object({ fullName: fullNameSchema, email: emailSchema });

export const userCreateSchema = profileSchema.extend({
  password: passwordSchema,
  /** Needs ROLE_USER_MANAGE when not empty */
  roleIds: z.array(idSchema).max(100).default([])
});

export const userUpdateSchema = profileSchema.extend({ id: idSchema });
export const userRolesSchema = z.object({ id: idSchema, roleIds: z.array(idSchema).max(100) });
export const userPasswordSchema = z.object({ id: idSchema, password: passwordSchema });

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Joriy parolni kiriting").max(PASSWORD_MAX),
  newPassword: passwordSchema
});

export const userListSchema = pageSchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(USER_STATUSES).optional(),
  /** Role code */
  role: z.string().max(100).optional(),
  sort: sortSchema(["fullName", "email", "status", "createdAt"]).optional()
});

export type UserCreateInput = z.input<typeof userCreateSchema>;
export type UserListInput = z.input<typeof userListSchema>;
