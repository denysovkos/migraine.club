CREATE TABLE "prior_preventive" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"substance" text NOT NULL,
	"custom_name" text,
	"dose_text" text,
	"start_month" text,
	"end_month" text,
	"outcome" text NOT NULL,
	"note" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "prior_preventive_user_id_idx" ON "prior_preventive" USING btree ("user_id");