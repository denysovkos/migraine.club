-- name: InsertShareLink :one
INSERT INTO doctor_share_link (user_id, token_hash, pin_hash, label, recipient_name, patient_display_name, expires_at,
  date_range_start, date_range_end, appointment_prep_id)
VALUES (@user_id, @token_hash, sqlc.narg('pin_hash'), sqlc.narg('label'), sqlc.narg('recipient_name'), sqlc.narg('patient_display_name'), @expires_at,
  sqlc.narg('date_range_start'), sqlc.narg('date_range_end'), sqlc.narg('appointment_prep_id'))
RETURNING *;

-- name: ListShareLinks :many
-- clinician_name is the name the doctor was verified under, so the patient
-- sees exactly who added the link to their clinician portal.
SELECT l.id, l.label, l.recipient_name, l.expires_at, l.access_count, l.last_accessed_at, l.is_revoked,
  l.created_at, l.claimed_at, COALESCE(c.full_name, '')::text AS clinician_name,
  (l.pin_hash IS NOT NULL)::boolean AS has_pin
FROM doctor_share_link l
LEFT JOIN LATERAL (
  SELECT a.full_name FROM doctor_verification_application a
  WHERE a.user_id = l.claimed_by_clinician_id AND a.status = 'approved'
  ORDER BY a.reviewed_at DESC NULLS LAST LIMIT 1
) c ON true
WHERE l.user_id = $1 ORDER BY l.created_at DESC;

-- name: RevokeShareLink :many
UPDATE doctor_share_link SET is_revoked = true, updated_at = @now
WHERE id = @id AND user_id = @user_id RETURNING id;

-- name: ShareLinkByTokenHash :one
SELECT * FROM doctor_share_link WHERE token_hash = $1 LIMIT 1;

-- name: TakeSharePinAttempt :many
-- Counted before the PIN is compared, so parallel guesses cannot pass the limit.
UPDATE doctor_share_link SET pin_attempts = pin_attempts + 1, updated_at = @now
WHERE id = @id AND pin_attempts < @max_attempts::int RETURNING id;

-- name: ResetSharePinAttempts :exec
UPDATE doctor_share_link SET pin_attempts = 0, updated_at = @now WHERE id = @id;

-- name: TouchShareLink :exec
UPDATE doctor_share_link SET access_count = access_count + 1, last_accessed_at = @now, updated_at = @now
WHERE id = @id;

-- name: UserPreferredLanguage :one
SELECT preferred_language FROM "user" WHERE id = $1 LIMIT 1;

-- name: SharePrep :one
SELECT appointment_date, visit_label, clinician_name, visit_reason, top_concerns, doctor_questions,
  personal_notes, generated_snapshot
FROM appointment_prep WHERE id = @id AND user_id = @user_id LIMIT 1;

-- name: ShareEpisodes :many
SELECT * FROM episode
WHERE user_id = @user_id
  AND (sqlc.narg('start')::timestamp IS NULL OR start_time >= sqlc.narg('start'))
  AND (sqlc.narg('end')::timestamp IS NULL OR start_time <= sqlc.narg('end'))
ORDER BY start_time DESC;

-- name: ShareIntakes :many
-- A medicine is logged as an intake, an acute dose, or both at once (same
-- medicine, same time), so doses without such an intake are added.
SELECT mi.episode_id, mi.taken_at, mi.dose, mi.unit, mi.medication_name, um.custom_name, mc.canonical_name
FROM medication_intakes mi
LEFT JOIN user_medications um ON mi.user_medication_id = um.id
LEFT JOIN medications_catalog mc ON um.catalog_medication_id = mc.id
WHERE mi.user_id = @user_id AND mi.episode_id = ANY(@episode_ids::int[])
UNION ALL
SELECT d.attack_id AS episode_id, d.taken_at, d.dose, d.unit, NULL::text AS medication_name, um.custom_name, mc.canonical_name
FROM acute_doses d
INNER JOIN user_medications um ON d.medication_id = um.id AND um.user_id = d.user_id
LEFT JOIN medications_catalog mc ON um.catalog_medication_id = mc.id
WHERE d.user_id = @user_id AND d.attack_id = ANY(@episode_ids::int[])
  AND NOT EXISTS (SELECT 1 FROM medication_intakes p WHERE p.user_id = d.user_id AND p.user_medication_id = d.medication_id AND p.taken_at = d.taken_at)
ORDER BY taken_at DESC;

-- name: ShareMedicationNames :many
-- A medicine is logged as an intake, an acute dose, or both at once (same
-- medicine, same time), so doses without such an intake are added.
SELECT mi.taken_at, mi.medication_name, um.custom_name, mc.canonical_name
FROM medication_intakes mi
LEFT JOIN user_medications um ON mi.user_medication_id = um.id
LEFT JOIN medications_catalog mc ON um.catalog_medication_id = mc.id
WHERE mi.user_id = @user_id AND mi.taken_at >= @from_time AND mi.taken_at < @to_time
UNION ALL
SELECT d.taken_at, NULL::text AS medication_name, um.custom_name, mc.canonical_name
FROM acute_doses d
INNER JOIN user_medications um ON d.medication_id = um.id AND um.user_id = d.user_id
LEFT JOIN medications_catalog mc ON um.catalog_medication_id = mc.id
WHERE d.user_id = @user_id AND d.taken_at >= @from_time AND d.taken_at < @to_time
  AND NOT EXISTS (SELECT 1 FROM medication_intakes p WHERE p.user_id = d.user_id AND p.user_medication_id = d.medication_id AND p.taken_at = d.taken_at);

-- name: ShareQuestionnaires :many
SELECT id, type, taken_at, score_total, score_details FROM questionnaire_responses
WHERE user_id = $1 ORDER BY taken_at DESC LIMIT 200;

-- name: IsVerifiedDoctor :one
SELECT is_doctor_verified FROM "user" WHERE id = $1 LIMIT 1;

-- name: ClaimShareLink :many
-- First verified doctor wins; claiming again as the same doctor is a no-op.
UPDATE doctor_share_link
SET claimed_by_clinician_id = @clinician_id, claimed_at = COALESCE(claimed_at, @now), updated_at = @now
WHERE id = @id AND (claimed_by_clinician_id IS NULL OR claimed_by_clinician_id = @clinician_id)
RETURNING id;

-- name: UnclaimShareLink :many
UPDATE doctor_share_link SET claimed_by_clinician_id = NULL, claimed_at = NULL, updated_at = @now
WHERE id = @id AND claimed_by_clinician_id = @clinician_id RETURNING id;

-- name: ClinicianPatients :many
SELECT id, user_id, patient_display_name, label, recipient_name, expires_at, date_range_start, date_range_end,
  claimed_at, last_accessed_at, is_revoked
FROM doctor_share_link WHERE claimed_by_clinician_id = $1 ORDER BY claimed_at DESC, id;

-- name: ClinicianPatientLink :one
SELECT * FROM doctor_share_link WHERE id = @id AND claimed_by_clinician_id = @clinician_id LIMIT 1;
