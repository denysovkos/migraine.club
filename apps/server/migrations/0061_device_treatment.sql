CREATE TABLE "device_treatment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"attack_id" integer,
	"kind" text NOT NULL,
	"custom_name" text,
	"purpose" text DEFAULT 'acute' NOT NULL,
	"duration_minutes" integer,
	"used_at" timestamp with time zone NOT NULL,
	"helped" text,
	"reminder_sent_at" timestamp with time zone,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "device_treatment" ADD CONSTRAINT "device_treatment_attack_id_episode_id_fk" FOREIGN KEY ("attack_id") REFERENCES "public"."episode"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "device_treatment_user_id_used_at_idx" ON "device_treatment" USING btree ("user_id","used_at");