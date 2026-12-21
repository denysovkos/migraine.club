ALTER TABLE "acute_doses" ADD COLUMN "return_reminder_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "dose_outcomes" ADD COLUMN "returned_within_24h" boolean;