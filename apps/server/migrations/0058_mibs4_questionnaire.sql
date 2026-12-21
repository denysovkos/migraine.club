ALTER TABLE "questionnaire_responses" DROP CONSTRAINT IF EXISTS "questionnaire_responses_type_chk";--> statement-breakpoint
ALTER TABLE "questionnaire_responses" ADD CONSTRAINT "questionnaire_responses_type_chk" CHECK ("type" IN ('HIT6', 'MIDAS', 'MSQ21', 'MIBS4'));
