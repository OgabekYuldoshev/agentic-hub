import { z } from "zod";

const DEV_SECRET = "dev-only-secret-change-me-in-production";
const DEV_AI_KEYS_SECRET = "dev-only-ai-keys-secret-change-in-production";
const DEV_ADMIN_PASSWORD = "Admin12345";
const DEV_QDRANT_KEY = "adliya-qdrant-dev-key";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    WEB_ORIGIN: z.url().transform((url) => new URL(url).origin),
    TRUST_PROXY: z.stringbool().default(false),
    DATABASE_URL: z.string().min(1),
    AUTH_SECRET: z.string().min(32),
    ADMIN_EMAIL: z.email().max(255).toLowerCase().default("admin@adliya.uz"),
    ADMIN_PASSWORD: z.string().min(8).max(100),
    S3_ENDPOINT: z.url(),
    S3_ACCESS_KEY: z.string().min(1),
    S3_SECRET_KEY: z.string().min(1),
    S3_BUCKET: z.string().min(3),
    QDRANT_URL: z.url(),
    QDRANT_API_KEY: z.string().min(1),
    AI_KEYS_SECRET: z.string().min(32),
    EMBEDDINGS_URL: z.url().default("http://localhost:11434/v1"),
    EMBEDDINGS_MODEL: z.string().min(1).default("bge-m3"),
    EMBEDDINGS_API_KEY: z.string().default(""),
    KNOWLEDGE_COLLECTION: z
      .string()
      .regex(/^[a-z0-9_]+$/)
      .default("adliya_knowledge")
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== "production") return;
    // The defaults are public (they are in .env.example)
    if (env.AUTH_SECRET === DEV_SECRET)
      ctx.addIssue({ code: "custom", path: ["AUTH_SECRET"], message: "The development secret is not allowed" });
    if (env.ADMIN_PASSWORD === DEV_ADMIN_PASSWORD)
      ctx.addIssue({ code: "custom", path: ["ADMIN_PASSWORD"], message: "The development password is not allowed" });
    if (env.QDRANT_API_KEY === DEV_QDRANT_KEY)
      ctx.addIssue({ code: "custom", path: ["QDRANT_API_KEY"], message: "The development key is not allowed" });
    if (env.AI_KEYS_SECRET === DEV_AI_KEYS_SECRET)
      ctx.addIssue({ code: "custom", path: ["AI_KEYS_SECRET"], message: "The development secret is not allowed" });
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}
