-- name: MohDoseRows :many
SELECT d.taken_at, m.medication_class FROM acute_doses d INNER JOIN user_medications m ON d.medication_id = m.id
WHERE d.user_id = @user_id AND m.is_acute = true AND d.taken_at >= @from_ts AND d.taken_at < @to_ts;

-- name: AcuteReportRows :many
SELECT d.id AS dose_id, d.medication_id, m.custom_name, c.canonical_name, m.medication_class, d.taken_at,
  o.helped, o.time_to_relief_minutes
FROM acute_doses d
INNER JOIN user_medications m ON d.medication_id = m.id
LEFT JOIN medications_catalog c ON m.catalog_medication_id = c.id
LEFT JOIN dose_outcomes o ON d.id = o.dose_id
WHERE d.user_id = @user_id AND m.is_acute = true AND d.taken_at >= @from_ts AND d.taken_at < @to_ts;

-- name: DoseWithOutcome :one
SELECT d.id AS dose_id, d.taken_at, d.dose, d.unit, d.attack_id, m.custom_name, c.canonical_name, m.is_acute,
  o.helped, o.back_to_normal_function, o.time_to_relief_minutes, o.returned_within_24h
FROM acute_doses d
INNER JOIN user_medications m ON d.medication_id = m.id AND m.user_id = d.user_id
LEFT JOIN medications_catalog c ON m.catalog_medication_id = c.id
LEFT JOIN dose_outcomes o ON d.id = o.dose_id
WHERE d.user_id = @user_id AND d.id = @id
LIMIT 1;

-- name: SetAcuteOutcomeReminder :exec
INSERT INTO user_outcome_settings (user_id, preferred_window_days, acute_outcome_reminder_enabled)
VALUES (@user_id, 28, @enabled)
ON CONFLICT (user_id) DO UPDATE SET acute_outcome_reminder_enabled = EXCLUDED.acute_outcome_reminder_enabled, updated_at = now();

-- name: SetMohAlertEnabled :exec
INSERT INTO user_outcome_settings (user_id, preferred_window_days, moh_alert_enabled)
VALUES (@user_id, 28, @enabled)
ON CONFLICT (user_id) DO UPDATE SET moh_alert_enabled = EXCLUDED.moh_alert_enabled, updated_at = now();

-- name: SetProdromeFollowUpEnabled :exec
INSERT INTO user_outcome_settings (user_id, preferred_window_days, prodrome_follow_up_enabled)
VALUES (@user_id, 28, @enabled)
ON CONFLICT (user_id) DO UPDATE SET prodrome_follow_up_enabled = EXCLUDED.prodrome_follow_up_enabled, updated_at = now();

-- name: SetMonthlySummaryEnabled :exec
INSERT INTO user_outcome_settings (user_id, preferred_window_days, monthly_summary_enabled)
VALUES (@user_id, 28, @enabled)
ON CONFLICT (user_id) DO UPDATE SET monthly_summary_enabled = EXCLUDED.monthly_summary_enabled, updated_at = now();

-- name: SetWeeklyRecapEnabled :exec
INSERT INTO user_outcome_settings (user_id, preferred_window_days, weekly_recap_enabled)
VALUES (@user_id, 28, @enabled)
ON CONFLICT (user_id) DO UPDATE SET weekly_recap_enabled = EXCLUDED.weekly_recap_enabled, updated_at = now();

-- name: SetMonthlyQuestsEnabled :exec
INSERT INTO user_outcome_settings (user_id, preferred_window_days, monthly_quests_enabled)
VALUES (@user_id, 28, @enabled)
ON CONFLICT (user_id) DO UPDATE SET monthly_quests_enabled = EXCLUDED.monthly_quests_enabled, updated_at = now();

-- name: SetDiaryReminder :exec
-- Saves the reminder switch and time. A change resets the back-off, so a
-- user who turns it back on starts fresh.
INSERT INTO user_outcome_settings (user_id, preferred_window_days, diary_reminder_enabled, diary_reminder_time)
VALUES (@user_id, 28, @enabled, @reminder_time)
ON CONFLICT (user_id) DO UPDATE SET diary_reminder_enabled = EXCLUDED.diary_reminder_enabled,
  diary_reminder_time = EXCLUDED.diary_reminder_time, diary_reminder_ignored = 0, updated_at = now();

-- name: SetDoseReturned :exec
-- Records whether the pain came back within a day of a dose that helped. It
-- is the same pain for every dose taken together with it, so doses within
-- two hours get the answer too.
UPDATE dose_outcomes SET returned_within_24h = @returned::boolean, updated_at = @now
WHERE dose_outcomes.user_id = @user_id AND dose_outcomes.helped = 'yes'
  AND dose_outcomes.dose_id IN (SELECT d.id FROM acute_doses d WHERE d.user_id = @user_id AND d.taken_at >= @from_ts AND d.taken_at <= @to_ts);

-- name: AssessmentDoses :many
-- Every acute dose since @since with its answers, oldest first.
SELECT d.id AS dose_id, d.medication_id, m.custom_name, c.canonical_name, d.taken_at,
  o.helped, o.back_to_normal_function, o.returned_within_24h
FROM acute_doses d
INNER JOIN user_medications m ON d.medication_id = m.id AND m.user_id = d.user_id
LEFT JOIN medications_catalog c ON m.catalog_medication_id = c.id
LEFT JOIN dose_outcomes o ON d.id = o.dose_id
WHERE d.user_id = @user_id AND m.is_acute = true AND d.taken_at >= @since AND d.taken_at <= @until
ORDER BY d.taken_at, d.id;
