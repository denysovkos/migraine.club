ALTER TABLE "user_medications" ADD COLUMN "stock_count" integer;--> statement-breakpoint
ALTER TABLE "user_medications" ADD COLUMN "stock_counted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_medications" ADD COLUMN "low_stock_threshold" integer;--> statement-breakpoint
ALTER TABLE "user_medications" ADD COLUMN "monthly_dose_limit" integer;