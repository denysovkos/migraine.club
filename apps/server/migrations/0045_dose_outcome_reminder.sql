ALTER TABLE "user_outcome_settings" ALTER COLUMN "acute_outcome_reminder_enabled" SET DEFAULT true;--> statement-breakpoint
-- Nothing has written this column before: every stored false is the old default, not a choice.
UPDATE "user_outcome_settings" SET "acute_outcome_reminder_enabled" = true WHERE "acute_outcome_reminder_enabled" = false;--> statement-breakpoint
ALTER TABLE "acute_doses" ADD COLUMN "outcome_reminder_sent_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "acute_doses_outcome_reminder_due_idx" ON "acute_doses" USING btree ("outcome_reminder_sent_at","taken_at");
