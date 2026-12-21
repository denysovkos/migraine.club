-- name: EvidencePreventives :many
-- Preventive treatments active at any point in [from_date, to_date]: started
-- by the end of the period and not stopped before it began.
SELECT name, kind, dose_text, start_date, status, stopped_at, stop_reason
FROM preventive_plan
WHERE user_id = @user_id AND start_date <= @to_date
  AND (stopped_at IS NULL OR stopped_at >= @from_ts)
ORDER BY start_date ASC, name ASC
LIMIT 100;

-- name: EvidenceQuestionnaires :many
SELECT type, score_total, taken_at FROM questionnaire_responses
WHERE user_id = @user_id AND type IN ('MIDAS', 'HIT6', 'MIBS4') AND taken_at >= @from_ts AND taken_at < @to_ts
ORDER BY taken_at ASC
LIMIT 200;
