ALTER TABLE "tool_servers" ADD COLUMN "base_urls" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- A REST API may answer at several domains; its tools now hold their whole address
UPDATE "tools" SET "request" = ("tools"."request" - 'path') || jsonb_build_object('url', "tool_servers"."base_url" || ("tools"."request"->>'path'))
	FROM "tool_servers" WHERE "tool_servers"."id" = "tools"."server_id" AND "tools"."request" IS NOT NULL;--> statement-breakpoint
UPDATE "tool_servers" SET "base_urls" = ARRAY[CASE WHEN "kind" = 'rest' THEN lower(substring("base_url" from '^[^:]+://[^/]+')) ELSE "base_url" END];
