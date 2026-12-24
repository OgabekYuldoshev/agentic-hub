-- People without an email get one made from their old login, so that everybody can still sign in
UPDATE "users" SET "email" = lower("username") || '@adliya.uz' WHERE "email" IS NULL;--> statement-breakpoint
DROP INDEX "users_username_key";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "username";