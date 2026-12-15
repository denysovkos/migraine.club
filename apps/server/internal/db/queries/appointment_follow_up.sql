-- name: GetAppointmentFollowUp :one
SELECT f.* FROM appointment_follow_up f
WHERE f.user_id = @user_id AND f.appointment_prep_id = @appointment_prep_id;

-- name: UpsertAppointmentFollowUp :one
INSERT INTO appointment_follow_up (user_id, appointment_prep_id, changes, recommendations, monitor, next_visit_date, created_at, updated_at)
SELECT p.user_id, p.id, @changes, sqlc.narg('recommendations'), @monitor, sqlc.narg('next_visit_date'), @now, @now
FROM appointment_prep p WHERE p.user_id = @user_id AND p.id = @appointment_prep_id
ON CONFLICT (appointment_prep_id) DO UPDATE SET
  changes = EXCLUDED.changes,
  recommendations = EXCLUDED.recommendations,
  monitor = EXCLUDED.monitor,
  next_visit_date = EXCLUDED.next_visit_date,
  updated_at = EXCLUDED.updated_at
WHERE appointment_follow_up.user_id = EXCLUDED.user_id
RETURNING *;

-- name: DeleteAppointmentFollowUp :execrows
DELETE FROM appointment_follow_up WHERE user_id = @user_id AND appointment_prep_id = @appointment_prep_id;

-- name: AppointmentPrepExists :one
SELECT EXISTS (SELECT 1 FROM appointment_prep WHERE user_id = @user_id AND id = @id);

-- name: LatestAppointmentFollowUp :one
SELECT f.id, f.appointment_prep_id, f.changes, f.recommendations, f.monitor, f.next_visit_date, f.updated_at,
  p.appointment_date, p.visit_label, p.clinician_name
FROM appointment_follow_up f
INNER JOIN appointment_prep p ON p.id = f.appointment_prep_id AND p.user_id = f.user_id
WHERE f.user_id = @user_id
  AND (sqlc.narg('before_prep')::uuid IS NULL OR p.appointment_date < (
    SELECT b.appointment_date FROM appointment_prep b WHERE b.user_id = @user_id AND b.id = sqlc.narg('before_prep')::uuid))
ORDER BY p.appointment_date DESC, f.updated_at DESC
LIMIT 1;
