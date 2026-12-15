-- name: GetActionPlan :one
SELECT * FROM action_plan WHERE user_id = $1;

-- name: UpsertActionPlan :one
INSERT INTO action_plan (user_id, steps, red_flags, custom_red_flags, doctor_name, doctor_phone, emergency_phone, notes, reviewed_on, updated_at, created_at)
VALUES (@user_id, @steps, @red_flags, @custom_red_flags, sqlc.narg('doctor_name'), sqlc.narg('doctor_phone'), sqlc.narg('emergency_phone'), sqlc.narg('notes'), sqlc.narg('reviewed_on'), @now, @now)
ON CONFLICT (user_id) DO UPDATE SET
  steps = EXCLUDED.steps,
  red_flags = EXCLUDED.red_flags,
  custom_red_flags = EXCLUDED.custom_red_flags,
  doctor_name = EXCLUDED.doctor_name,
  doctor_phone = EXCLUDED.doctor_phone,
  emergency_phone = EXCLUDED.emergency_phone,
  notes = EXCLUDED.notes,
  reviewed_on = EXCLUDED.reviewed_on,
  updated_at = EXCLUDED.updated_at
RETURNING *;

-- name: DeleteActionPlan :execrows
DELETE FROM action_plan WHERE user_id = $1;
