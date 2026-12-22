-- name: CreateDeviceTreatment :one
-- @attack_id must be the user's own attack; anything else is saved as none.
INSERT INTO device_treatment (user_id, attack_id, kind, custom_name, purpose, duration_minutes, used_at)
VALUES (@user_id, (SELECT e.id FROM episode e WHERE e.id = sqlc.narg('attack_id')::int AND e.user_id = @user_id),
  @kind, sqlc.narg('custom_name'), @purpose, sqlc.narg('duration_minutes'), @used_at)
RETURNING id;

-- name: OngoingAttackAt :one
-- The user's running attack that had begun by @at.
SELECT id FROM episode WHERE user_id = @user_id AND is_ongoing = true AND start_time <= @at
ORDER BY start_time DESC LIMIT 1;

-- name: ListDeviceTreatments :many
SELECT * FROM device_treatment WHERE user_id = @user_id AND used_at >= @from_ts AND used_at < @to_ts
ORDER BY used_at DESC, id;

-- name: GetDeviceTreatment :one
SELECT * FROM device_treatment WHERE user_id = @user_id AND id = @id;

-- name: AnswerDeviceTreatment :execrows
UPDATE device_treatment SET helped = @helped::text, updated_at = now() WHERE user_id = @user_id AND id = @id;

-- name: DeleteDeviceTreatment :execrows
DELETE FROM device_treatment WHERE user_id = @user_id AND id = @id;

-- name: ClaimDeviceOutcomeReminders :many
-- Marks acute sessions whose "did it help?" push is due and returns them, under
-- the same rules and the same switch as ClaimDoseOutcomeReminders.
UPDATE device_treatment SET reminder_sent_at = @sent_at, updated_at = now()
WHERE device_treatment.id IN (
  SELECT d.id FROM device_treatment d
  WHERE d.reminder_sent_at IS NULL AND d.helped IS NULL AND d.purpose = 'acute'
    AND d.used_at <= @due_before AND d.used_at > @not_before
    AND COALESCE((SELECT s.acute_outcome_reminder_enabled FROM user_outcome_settings s WHERE s.user_id = d.user_id), true)
    AND EXISTS (SELECT 1 FROM push_subscription p WHERE p.user_id = d.user_id)
    AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = d.user_id AND c.withdrawn_at IS NULL
      AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
  ORDER BY d.used_at
  LIMIT @lim
  FOR UPDATE OF d SKIP LOCKED)
RETURNING id, user_id, kind, custom_name;
