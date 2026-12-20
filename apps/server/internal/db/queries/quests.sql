-- name: QuestHit6Taken :one
-- Whether a HIT-6 was taken in [from, to).
SELECT EXISTS (
  SELECT 1 FROM questionnaire_responses
  WHERE user_id = @user_id AND type = 'HIT6' AND taken_at >= @from_time AND taken_at < @to_time
)::bool AS taken;

-- name: QuestDoseRatings :many
-- Acute doses taken in [from, to), oldest first, and whether each was rated.
SELECT d.id::text AS dose_id, (o.id IS NOT NULL)::bool AS rated
FROM acute_doses d
LEFT JOIN dose_outcomes o ON o.dose_id = d.id
WHERE d.user_id = @user_id AND d.taken_at >= @from_time AND d.taken_at < @to_time
ORDER BY d.taken_at;

-- name: QuestCycleDays :one
-- Whether cycle tracking is on, and how many bleeding days fall in [from, to].
SELECT COALESCE((SELECT c.enabled FROM cycle_settings c WHERE c.user_id = @user_id::text), false)::bool AS enabled,
  (SELECT count(*) FROM cycle_bleeding_day b
   WHERE b.user_id = @user_id::text AND b.bleeding AND b.local_date >= @from_date AND b.local_date <= @to_date)::int AS days;
