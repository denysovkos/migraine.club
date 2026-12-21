-- name: ListPriorPreventives :many
SELECT * FROM prior_preventive WHERE user_id = $1 ORDER BY start_month NULLS LAST, created_at;

-- name: CreatePriorPreventive :one
INSERT INTO prior_preventive (user_id, substance, custom_name, dose_text, start_month, end_month, outcome, note)
VALUES (@user_id, @substance, sqlc.narg('custom_name'), sqlc.narg('dose_text'), sqlc.narg('start_month'), sqlc.narg('end_month'), @outcome, sqlc.narg('note'))
RETURNING *;

-- name: UpdatePriorPreventive :one
UPDATE prior_preventive SET substance = @substance, custom_name = sqlc.narg('custom_name'), dose_text = sqlc.narg('dose_text'),
  start_month = sqlc.narg('start_month'), end_month = sqlc.narg('end_month'), outcome = @outcome, note = sqlc.narg('note'), updated_at = now()
WHERE user_id = @user_id AND id = @id
RETURNING *;

-- name: DeletePriorPreventive :execrows
DELETE FROM prior_preventive WHERE user_id = @user_id AND id = @id;

-- name: SideEffectWeeksByPlan :many
-- Weekly check-ins that reported side effects, per plan and severity.
SELECT plan_id, side_effects, count(*)::int AS weeks
FROM preventive_weekly_check_in
WHERE user_id = @user_id AND side_effects <> 'none'
GROUP BY plan_id, side_effects;

-- name: SideEffectsBetween :many
-- The severities of a plan's weekly check-ins for weeks starting in the range.
SELECT side_effects FROM preventive_weekly_check_in
WHERE user_id = @user_id AND plan_id = @plan_id AND week_start_local_date BETWEEN @from_date AND @to_date;
