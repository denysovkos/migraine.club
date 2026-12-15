ALTER TABLE "doctor_share_link" ADD COLUMN "claimed_by_clinician_id" text;--> statement-breakpoint
ALTER TABLE "doctor_share_link" ADD COLUMN "claimed_at" timestamp;--> statement-breakpoint
CREATE INDEX "doctor_share_link_claimed_by_idx" ON "doctor_share_link" USING btree ("claimed_by_clinician_id");