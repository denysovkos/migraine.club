CREATE TABLE "health_access_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"event" text NOT NULL,
	"actor_id" text,
	"share_link_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "health_access_log" ADD CONSTRAINT "health_access_log_share_link_id_doctor_share_link_id_fk" FOREIGN KEY ("share_link_id") REFERENCES "public"."doctor_share_link"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "health_access_log_user_created_idx" ON "health_access_log" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "health_access_log_created_idx" ON "health_access_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "staff_audit_log_created_idx" ON "staff_audit_log" USING btree ("created_at");