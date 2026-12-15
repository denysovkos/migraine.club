ALTER TABLE "episode" ADD COLUMN "prodrome_symptoms" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "prodrome_hours_before" integer;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "postdrome_symptoms" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "episode" ADD COLUMN "postdrome_hours" integer;