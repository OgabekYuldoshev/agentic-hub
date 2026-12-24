import { z } from "zod";

/** Sections of the permission picker, in display order. */
export const PERMISSION_GROUPS = {
  USER: "Foydalanuvchilar",
  ROLE: "Rollar",
  FILE: "Fayllar",
  AI: "AI modellar",
  AGENT: "Agentlar",
  KNOWLEDGE: "Bilim bazalari",
  TOOL: "Toollar",
  INTEGRATION: "Integratsiyalar"
} as const;

export type PermissionGroup = keyof typeof PERMISSION_GROUPS;

/**
 * The single source of truth for permissions: the API checks these codes, the UI labels them, and the API copies them
 * into the database at startup. A new module adds its codes here.
 */
export const PERMISSIONS = {
  USER_READ: { group: "USER", label: "Foydalanuvchilarni ko'rish" },
  USER_CREATE: { group: "USER", label: "Foydalanuvchi qo'shish" },
  USER_UPDATE: { group: "USER", label: "Foydalanuvchini tahrirlash, bloklash, parolini tiklash" },
  USER_DELETE: { group: "USER", label: "Foydalanuvchini o'chirish" },
  ROLE_READ: { group: "ROLE", label: "Rollar va ruxsatlarni ko'rish" },
  ROLE_CREATE: { group: "ROLE", label: "Rol yaratish" },
  ROLE_UPDATE: { group: "ROLE", label: "Rol nomi va tavsifini tahrirlash" },
  ROLE_DELETE: { group: "ROLE", label: "Rolni o'chirish" },
  ROLE_ASSIGN_PERMISSIONS: { group: "ROLE", label: "Rol ruxsatlarini o'zgartirish" },
  ROLE_USER_MANAGE: { group: "ROLE", label: "Foydalanuvchilarga rol biriktirish" },
  FILE_UPLOAD: { group: "FILE", label: "Fayl yuklash" },
  FILE_READ: { group: "FILE", label: "Boshqalar yuklagan fayllarni ko'rish va yuklab olish" },
  FILE_DELETE: { group: "FILE", label: "Boshqalar yuklagan fayllarni o'chirish" },
  AI_MODEL_READ: { group: "AI", label: "AI modellar va ulanishlarni ko'rish" },
  AI_MODEL_MANAGE: { group: "AI", label: "AI model va ulanishlarni qo'shish, tahrirlash, o'chirish, sinash" },
  AGENT_USE: { group: "AGENT", label: "Agentlardan foydalanish" },
  AGENT_READ: { group: "AGENT", label: "Agentlar sozlamalarini ko'rish" },
  AGENT_MANAGE: { group: "AGENT", label: "Agent yaratish, tahrirlash, o'chirish, sinash" },
  KNOWLEDGE_READ: { group: "KNOWLEDGE", label: "Bilim bazalari va hujjatlarini ko'rish, ulardan qidirish" },
  KNOWLEDGE_MANAGE: { group: "KNOWLEDGE", label: "Bilim bazasi va hujjatlarni qo'shish, tahrirlash, o'chirish" },
  TOOL_READ: { group: "TOOL", label: "Ulangan tizimlar va toollarni ko'rish, agentga ulash" },
  TOOL_MANAGE: { group: "TOOL", label: "Tizim va toollarni qo'shish, tahrirlash, o'chirish, sinash" },
  INTEGRATION_READ: { group: "INTEGRATION", label: "Integratsiyalar va ularning hisobotini ko'rish" },
  INTEGRATION_MANAGE: { group: "INTEGRATION", label: "Integratsiya va API kalitlarni qo'shish, tahrirlash, o'chirish" }
} as const satisfies Record<string, { group: PermissionGroup; label: string }>;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_CODES = Object.keys(PERMISSIONS) as [Permission, ...Permission[]];

export const permissionSchema = z.enum(PERMISSION_CODES);

export function isPermission(code: string): code is Permission {
  return Object.hasOwn(PERMISSIONS, code);
}

/** One code, several where all are required, or `{ anyOf }` where one is enough. */
export type PermissionCheck = Permission | readonly Permission[] | { readonly anyOf: readonly Permission[] };

export function satisfies(held: ReadonlySet<Permission>, check: PermissionCheck): boolean {
  if (typeof check === "string") return held.has(check);
  if ("anyOf" in check) return check.anyOf.some((code) => held.has(code));
  return check.every((code) => held.has(code));
}

/** Holds every permission; its permissions cannot be edited. */
export const SUPER_ADMIN_ROLE = "SUPER_ADMIN";
/** Given to every new user; job roles only add to it. */
export const DEFAULT_ROLE = "USER";
/** The default role always keeps these. */
export const DEFAULT_ROLE_PERMISSIONS: readonly Permission[] = ["FILE_UPLOAD"];
