CREATE TABLE "appointment_follow_up" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"appointment_prep_id" uuid NOT NULL,
	"changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"recommendations" text,
	"monitor" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"next_visit_date" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointment_follow_up_appointment_prep_id_unique" UNIQUE("appointment_prep_id")
);
--> statement-breakpoint
ALTER TABLE "appointment_follow_up" ADD CONSTRAINT "appointment_follow_up_appointment_prep_id_appointment_prep_id_fk" FOREIGN KEY ("appointment_prep_id") REFERENCES "public"."appointment_prep"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointment_follow_up_user_idx" ON "appointment_follow_up" USING btree ("user_id");