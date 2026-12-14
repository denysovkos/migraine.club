ALTER TABLE "user_outcome_settings" ADD COLUMN "moh_alert_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "user_outcome_settings" ADD COLUMN "moh_alert_level" text DEFAULT 'ok' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_outcome_settings" ADD COLUMN "moh_alert_notified_at" timestamp with time zone;