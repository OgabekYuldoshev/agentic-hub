import { z } from "zod";

import { idSchema, pageSchema, sortSchema } from "./common.ts";

export const USER_STATUSES = ["ACTIVE", "BLOCKED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,50}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 100;

export const usernameSchema = z
  .string()
  .trim()
  .regex(USERNAME_PATTERN, "3–50 ta belgi: lotin harflari, raqamlar, nuqta, _ yoki -")
  .toLowerCase();

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Kamida ${PASSWORD_MIN} ta belgi`)
  .max(PASSWORD_MAX, `Ko'pi bilan ${PASSWORD_MAX} ta belgi`);

const fullNameSchema = z.string().trim().min(1, "F.I.Sh. ni kiriting").max(255, "Ko'pi bilan 255 ta belgi");

/** Empty means "no email". */
const emailSchema = z
  .union([z.literal(""), z.email("Elektron pochta noto'g'ri").max(255, "Ko'pi bilan 255 ta belgi")])
  .nullable()
  .transform((value) => value?.toLowerCase() || null);

export const profileSchema = z.object({ fullName: fullNameSchema, email: emailSchema });

export const userCreateSchema = profileSchema.extend({
  username: usernameSchema,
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
  sort: sortSchema(["fullName", "username", "email", "status", "createdAt"]).optional()
});

export type UserCreateInput = z.input<typeof userCreateSchema>;
export type UserListInput = z.input<typeof userListSchema>;
