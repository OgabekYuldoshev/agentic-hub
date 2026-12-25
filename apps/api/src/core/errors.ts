import { type AppErrorCode, INTEGRATION_KEYS_MAX, KNOWLEDGE_FILE_TYPES } from "@agentic-hub/contracts";
import { TRPCError } from "@trpc/server";

type TrpcCode = TRPCError["code"];

/** Every expected failure: how it maps to HTTP (through tRPC) and what people read. */
const ERRORS = {
  UNAUTHENTICATED: ["UNAUTHORIZED", "Tizimga kiring"],
  ACCESS_DENIED: ["FORBIDDEN", "Bu amal uchun ruxsatingiz yo'q"],
  MISSING_PERMISSIONS: ["FORBIDDEN", "O'zingizda yo'q ruxsatlarni bera yoki ola olmaysiz"],
  NOT_FOUND: ["NOT_FOUND", "Ma'lumot topilmadi"],
  EMAIL_TAKEN: ["CONFLICT", "Bu elektron pochta band"],
  ROLE_CODE_TAKEN: ["CONFLICT", "Bu kodli rol mavjud"],
  ROLE_NOT_FOUND: ["NOT_FOUND", "Rol topilmadi"],
  ROLE_IN_USE: ["CONFLICT", "Rol foydalanuvchilarga biriktirilgan, avval ulardan olib tashlang"],
  SYSTEM_ROLE_PROTECTED: ["CONFLICT", "Tizim rolini o'zgartirib yoki o'chirib bo'lmaydi"],
  SUPER_ADMIN_PROTECTED: ["CONFLICT", "SUPER_ADMIN ruxsatlarini o'zgartirib bo'lmaydi"],
  DEFAULT_ROLE_PERMISSIONS: ["CONFLICT", "Standart rolning asosiy ruxsatlarini olib bo'lmaydi"],
  BOOTSTRAP_ADMIN_PROTECTED: [
    "CONFLICT",
    "Bosh administratorni o'chirib, bloklab, huquqini olib yoki pochtasini o'zgartirib bo'lmaydi"
  ],
  LAST_SUPER_ADMIN: ["CONFLICT", "Oxirgi faol SUPER_ADMIN huquqini olib bo'lmaydi"],
  SELF_LOCKOUT: ["CONFLICT", "O'zingizni bloklay yoki o'chira olmaysiz"],
  SELF_ROLE_REMOVAL: ["CONFLICT", "O'zingizdan rolni olib tashlay olmaysiz"],
  SELF_PASSWORD_RESET: ["CONFLICT", "O'z parolingizni profil sahifasida o'zgartiring"],
  INVALID_CURRENT_PASSWORD: ["BAD_REQUEST", "Joriy parol noto'g'ri"],
  TOO_MANY_ATTEMPTS: ["TOO_MANY_REQUESTS", "Urinishlar soni oshib ketdi. Birozdan so'ng qayta urinib ko'ring"],
  FILE_INVALID: ["BAD_REQUEST", "Fayl noto'g'ri yoki qo'llab-quvvatlanmaydi"],
  FILE_TOO_LARGE: ["PAYLOAD_TOO_LARGE", "Fayl hajmi ruxsat etilganidan katta"],
  AI_PROVIDER_NOT_FOUND: ["NOT_FOUND", "Ulanish topilmadi"],
  AI_PROVIDER_NAME_TAKEN: ["CONFLICT", "Bu nomli ulanish mavjud"],
  AI_PROVIDER_IN_USE: ["CONFLICT", "Ulanishda modellar bor, avval ularni o'chiring"],
  AI_BASE_URL_REQUIRED: ["BAD_REQUEST", "Server manzilini kiriting"],
  AI_KEY_REQUIRED: ["BAD_REQUEST", "API kalitni kiriting"],
  AI_KEY_UNREADABLE: ["CONFLICT", "Saqlangan API kalitni o'qib bo'lmadi, uni qayta kiriting"],
  AI_MODEL_NOT_FOUND: ["NOT_FOUND", "Model topilmadi"],
  AI_MODEL_NAME_TAKEN: ["CONFLICT", "Bu nomli model mavjud"],
  AI_MODEL_DISABLED: ["CONFLICT", "Model yoki uning ulanishi o'chirib qo'yilgan"],
  AI_UNAVAILABLE: ["BAD_GATEWAY", "AI server bilan ishlab bo'lmadi"],
  AI_MODEL_IN_USE: ["CONFLICT", "Modeldan agentlar foydalanyapti, avval ularga boshqa model tanlang"],
  AI_PROVIDER_USED_INTERNALLY: ["CONFLICT", "Ulanishdan faqat ichki model bilan ishlaydigan agentlar foydalanyapti"],
  AGENT_NOT_FOUND: ["NOT_FOUND", "Agent topilmadi"],
  AGENT_NAME_TAKEN: ["CONFLICT", "Bu nomli agent mavjud"],
  AGENT_INTERNAL_ONLY: ["CONFLICT", "Bu agentga tashqi modelni ulab bo'lmaydi"],
  KNOWLEDGE_BASE_NOT_FOUND: ["NOT_FOUND", "Bilim bazasi topilmadi"],
  KNOWLEDGE_BASE_NAME_TAKEN: ["CONFLICT", "Bu nomli bilim bazasi mavjud"],
  KNOWLEDGE_BASE_IN_USE: ["CONFLICT", "Bilim bazasidan agentlar foydalanyapti, avval uni ulardan uzing"],
  KNOWLEDGE_USED_OUTSIDE: ["CONFLICT", "Bazadan tashqi modelga ruxsati bor agentlar foydalanyapti"],
  KNOWLEDGE_NEEDS_INTERNAL_AGENT: ["CONFLICT", "Bu bazalar faqat ichki modelda ishlaydigan agentga ulanadi"],
  KNOWLEDGE_DOCUMENT_EXISTS: ["CONFLICT", "Bu fayl bazaga avval yuklangan"],
  KNOWLEDGE_FILE_UNSUPPORTED: ["BAD_REQUEST", `Faqat ${KNOWLEDGE_FILE_TYPES} fayllari qabul qilinadi`],
  KNOWLEDGE_UNAVAILABLE: ["BAD_GATEWAY", "Hujjatlardan qidirib bo'lmadi, birozdan so'ng qayta urinib ko'ring"],
  KNOWLEDGE_MODEL_NOT_SET: ["CONFLICT", "Bilim bazalari uchun model tanlanmagan"],
  KNOWLEDGE_MODEL_EXTERNAL: ["CONFLICT", "Hujjatlar tashqi serverga yuborilmaydi: ichki ulanishdagi modelni tanlang"],
  KNOWLEDGE_MODEL_IN_USE: ["CONFLICT", "Model bilim bazalari uchun tanlangan, avval ularga boshqa model tanlang"],
  AI_MODEL_WRONG_PURPOSE: ["CONFLICT", "Bu turdagi model bu ishga yaramaydi"],
  TOOL_SERVER_NOT_FOUND: ["NOT_FOUND", "Tizim topilmadi"],
  TOOL_SERVER_NAME_TAKEN: ["CONFLICT", "Bu nomli tizim mavjud"],
  TOOL_SERVER_IN_USE: ["CONFLICT", "Tizim toollaridan agentlar foydalanyapti, avval ularni agentlardan uzing"],
  TOOL_SERVER_DISABLED: ["CONFLICT", "Tizim o'chirib qo'yilgan"],
  TOOL_SERVER_WRONG_KIND: ["CONFLICT", "Bu amal bunday turdagi tizimga to'g'ri kelmaydi"],
  TOOL_SECRET_REQUIRED: ["BAD_REQUEST", "Kalitni kiriting"],
  TOOL_SECRET_UNREADABLE: ["CONFLICT", "Saqlangan kalitni o'qib bo'lmadi, uni qayta kiriting"],
  TOOL_ADDRESS_UNKNOWN: ["BAD_REQUEST", "Bu domen tizim manzillarida yo'q, avval uni tizimga qo'shing"],
  TOOL_ADDRESS_IN_USE: ["CONFLICT", "Olib tashlangan manzilda toollar bor"],
  TOOL_UNAVAILABLE: ["BAD_GATEWAY", "Tizim bilan ishlab bo'lmadi"],
  TOOL_NOT_FOUND: ["NOT_FOUND", "Tool topilmadi"],
  TOOL_NAME_TAKEN: ["CONFLICT", "Tizimda bu nomli tool mavjud"],
  TOOL_IN_USE: ["CONFLICT", "Tooldan agentlar foydalanyapti, avval uni ulardan uzing"],
  TOOL_CHANGES_DATA: ["CONFLICT", "Ma'lumotni o'zgartiradigan toollar hozircha ishlatilmaydi"],
  TOOL_NEEDS_INTERNAL_AGENT: ["CONFLICT", "Bu tizim toollari faqat ichki modelda ishlaydigan agentga ulanadi"],
  TOOL_OUTSIDE_NETWORK: ["CONFLICT", "Faqat ichki agentga tashqi tizim toollari ulanmaydi"],
  AI_MODEL_WITHOUT_TOOLS: ["CONFLICT", "Agentning modeli tool chaqira olmaydi, boshqa model tanlang"],
  AI_MODEL_TOOLS_IN_USE: ["CONFLICT", "Bu modeldagi agentlarga toollar ulangan"],
  AGENT_IN_USE: ["CONFLICT", "Agentdan integratsiyalar foydalanyapti, avval uni ulardan uzing"],
  INTEGRATION_NOT_FOUND: ["NOT_FOUND", "Integratsiya topilmadi"],
  INTEGRATION_NAME_TAKEN: ["CONFLICT", "Bu nomli integratsiya mavjud"],
  INTEGRATION_TOO_MANY_KEYS: [
    "CONFLICT",
    `Ko'pi bilan ${INTEGRATION_KEYS_MAX} ta kalit bo'ladi, avval eskisini o'chiring`
  ],
  INTEGRATION_KEY_NOT_FOUND: ["NOT_FOUND", "Kalit topilmadi"]
} as const satisfies Record<AppErrorCode, readonly [TrpcCode, string]>;

/** An expected failure with a code clients can branch on. `field` puts the message on that form input. */
export class AppError extends TRPCError {
  readonly appCode: AppErrorCode;
  readonly field: string | undefined;

  constructor(appCode: AppErrorCode, options: { detail?: string; field?: string } = {}) {
    const [code, message] = ERRORS[appCode];
    super({ code, message: options.detail ? `${message}: ${options.detail}` : message });
    this.name = "AppError";
    this.appCode = appCode;
    this.field = options.field;
  }
}

/** The name of the violated constraint when `error` is a Postgres unique or foreign key violation. */
export function violatedConstraint(error: unknown): string | null {
  for (let current = error; current instanceof Error; current = current.cause) {
    const { code, constraint } = current as { code?: unknown; constraint?: unknown };
    if ((code === "23505" || code === "23503") && typeof constraint === "string") return constraint;
  }
  return null;
}
