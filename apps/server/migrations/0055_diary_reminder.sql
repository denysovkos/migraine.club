ALTER TABLE "user_outcome_settings" ADD COLUMN "diary_reminder_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user_outcome_settings" ADD COLUMN "diary_reminder_time" text DEFAULT '20:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_outcome_settings" ADD COLUMN "diary_reminder_sent_date" text;--> statement-breakpoint
ALTER TABLE "user_outcome_settings" ADD COLUMN "diary_reminder_ignored" integer DEFAULT 0 NOT NULL;