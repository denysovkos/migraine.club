CREATE TABLE "email_consent_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"topic" text NOT NULL,
	"subscribed" boolean NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_preference" (
	"user_id" text PRIMARY KEY NOT NULL,
	"monthly_summary" boolean DEFAULT false NOT NULL,
	"locale" text,
	"show_numbers" boolean DEFAULT false NOT NULL,
	"suppressed_at" timestamp with time zone,
	"suppressed_reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_send" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"period_key" text NOT NULL,
	"status" text DEFAULT 'sending' NOT NULL,
	"provider_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "email_consent_event_user_id_idx" ON "email_consent_event" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "email_send_user_kind_period_uidx" ON "email_send" USING btree ("user_id","kind","period_key");--> statement-breakpoint
CREATE INDEX "email_send_provider_id_idx" ON "email_send" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "email_send_created_at_idx" ON "email_send" USING btree ("created_at");