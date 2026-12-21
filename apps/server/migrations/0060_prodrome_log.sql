CREATE TABLE "prodrome_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"felt_at" timestamp NOT NULL,
	"symptoms" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pain_came" boolean,
	"follow_up_sent_at" timestamp with time zone,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_outcome_settings" ADD COLUMN "prodrome_follow_up_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "prodrome_log_user_id_felt_at_idx" ON "prodrome_log" USING btree ("user_id","felt_at");