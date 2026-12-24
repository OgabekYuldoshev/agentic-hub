CREATE TYPE "public"."ai_model_purpose" AS ENUM('CHAT', 'EMBEDDING');--> statement-breakpoint
CREATE TABLE "knowledge_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"embedding_model_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "knowledge_settings_single_row" CHECK ("knowledge_settings"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "ai_models" ADD COLUMN "purpose" "ai_model_purpose" DEFAULT 'CHAT' NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge_cleanups" ADD COLUMN "indexed_in" text;--> statement-breakpoint
ALTER TABLE "knowledge_settings" ADD CONSTRAINT "knowledge_settings_embedding_model_id_ai_models_id_fk" FOREIGN KEY ("embedding_model_id") REFERENCES "public"."ai_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- The model used to be set in the environment. Where the default one is already listed, it goes on without a new choice
UPDATE "ai_models" SET "purpose" = 'EMBEDDING', "supports_tools" = false, "supports_vision" = false
WHERE ("model_id" ILIKE '%embed%' OR "model_id" ILIKE 'bge-m3%')
  AND NOT EXISTS (SELECT 1 FROM "agents" WHERE "agents"."model_id" = "ai_models"."id");--> statement-breakpoint
INSERT INTO "knowledge_settings" ("embedding_model_id")
SELECT "ai_models"."id" FROM "ai_models"
INNER JOIN "ai_providers" ON "ai_providers"."id" = "ai_models"."provider_id"
WHERE "ai_models"."purpose" = 'EMBEDDING' AND "ai_models"."model_id" IN ('bge-m3', 'bge-m3:latest')
  AND NOT "ai_providers"."is_external"
ORDER BY "ai_models"."created_at" LIMIT 1;
