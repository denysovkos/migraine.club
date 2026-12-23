ALTER TABLE "doctor_share_link" RENAME COLUMN "token" TO "token_hash";--> statement-breakpoint
-- Links handed out before keep working: only their hash is kept from here on.
UPDATE "doctor_share_link" SET "token_hash" = encode(sha256(convert_to("token_hash", 'UTF8')), 'hex');--> statement-breakpoint
ALTER TABLE "doctor_share_link" DROP CONSTRAINT "doctor_share_link_token_unique";--> statement-breakpoint
DROP INDEX "doctor_share_link_token_idx";--> statement-breakpoint
ALTER TABLE "doctor_share_link" ADD COLUMN "pin_hash" text;--> statement-breakpoint
ALTER TABLE "doctor_share_link" ADD COLUMN "pin_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_share_link_token_hash_idx" ON "doctor_share_link" USING btree ("token_hash");