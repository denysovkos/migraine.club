CREATE TABLE "action_plan" (
	"user_id" text PRIMARY KEY NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"red_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"custom_red_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"doctor_name" text,
	"doctor_phone" text,
	"emergency_phone" text,
	"notes" text,
	"reviewed_on" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
