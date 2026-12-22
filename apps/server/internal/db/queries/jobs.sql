-- name: ClaimStaleEpisodes :many
UPDATE episode SET stale_reminder_sent_at = @sent_at, stale_reminder_count = stale_reminder_count + 1, updated_at = @updated_at
WHERE episode.end_time IS NULL AND episode.start_time < @cutoff AND episode.stale_reminder_sent_at IS NULL
  AND episode.id IN (SELECT e.id FROM episode e WHERE e.end_time IS NULL AND e.start_time < @cutoff AND e.stale_reminder_sent_at IS NULL
    AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = e.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3 LIMIT @lim)
RETURNING episode.id, episode.user_id, episode.start_time;

-- name: UserLanguages :many
SELECT id, preferred_language FROM "user" WHERE id = ANY(@ids::text[]);

-- name: ReminderPlans :many
SELECT id, user_id, name, kind, dose_text, schedule_type, schedule_payload, start_date, reminder_times,
  COALESCE((SELECT to_char(max(i.local_date), 'YYYY-MM-DD') FROM preventive_intake_event i WHERE i.plan_id = p.id AND i.state = 'taken'), '')::text AS last_taken
FROM preventive_plan p WHERE p.status = 'active' AND p.reminders_enabled = true
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = p.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3;

-- name: PlanIntakeState :one
SELECT state FROM preventive_intake_event WHERE plan_id = @plan_id AND local_date = @local_date LIMIT 1;

-- name: SentReminderSlots :many
SELECT time_slot FROM preventive_reminder_log
WHERE plan_id = @plan_id AND local_date = @local_date AND time_slot = ANY(@slots::text[]);

-- name: LogReminder :exec
INSERT INTO preventive_reminder_log (user_id, plan_id, local_date, time_slot) VALUES (@user_id, @plan_id, @local_date, @time_slot)
ON CONFLICT DO NOTHING;

-- name: ActiveEnrollmentsWithConfig :many
SELECT sqlc.embed(e), s.notifications_config
FROM program_enrollment e LEFT JOIN program_settings s ON e.user_id = s.user_id
WHERE e.status = 'active' AND (sqlc.narg('program_id')::text IS NULL OR e.program_id = sqlc.narg('program_id'))
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = e.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3;

-- name: NotificationSentOn :one
SELECT EXISTS (SELECT 1 FROM program_notification_log WHERE user_id = @user_id AND program_id = @program_id
  AND kind = @kind AND local_date = @local_date) AS sent;

-- name: NotificationSentForAttack :one
SELECT EXISTS (SELECT 1 FROM program_notification_log WHERE user_id = @user_id AND kind = @kind AND attack_id = @attack_id) AS sent;

-- name: LogProgramNotification :exec
INSERT INTO program_notification_log (user_id, program_id, kind, local_date, attack_id)
VALUES (@user_id, @program_id, @kind, @local_date, sqlc.narg('attack_id'));

-- name: OngoingAttacksSince :many
SELECT id, start_time, onset_at FROM episode WHERE user_id = @user_id AND is_ongoing = true AND start_time >= @since;

-- name: AttackHasDose :one
SELECT EXISTS (SELECT 1 FROM acute_doses WHERE user_id = @user_id AND attack_id = @attack_id) AS has;

-- name: ActiveConsentUsers :many
SELECT DISTINCT u.user_id FROM user_consent u WHERE u.consent_type = 'health_data' AND u.withdrawn_at IS NULL
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = u.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3 LIMIT $1;

-- name: AlertEnabledUsers :many
SELECT w.user_id, w.lat, w.lon, w.timezone, u.preferred_language FROM user_weather_settings w
JOIN "user" u ON u.id = w.user_id WHERE w.alerts_enabled = true AND w.timezone IS NOT NULL
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = w.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3;

-- name: PressureThresholdUsers :many
SELECT w.user_id, w.lat, w.lon, w.timezone, w.pressure_drop_threshold_hpa, u.preferred_language FROM user_weather_settings w
JOIN "user" u ON u.id = w.user_id WHERE w.pressure_drop_threshold_hpa IS NOT NULL AND w.timezone IS NOT NULL
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = w.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3;

-- name: InsertRiskAlertRun :many
INSERT INTO risk_alert_run (user_id, local_date, type, status) VALUES (@user_id, @local_date, @type, 'skipped')
ON CONFLICT DO NOTHING RETURNING id;

-- name: UpdateRiskAlertRun :exec
UPDATE risk_alert_run SET status = @status, details = @details WHERE user_id = @user_id AND local_date = @local_date AND type = @type;

-- name: LatestGfzRaw :one
SELECT raw FROM solar_activity_snapshot WHERE source = 'gfz' ORDER BY timestamp_utc DESC LIMIT 1;

-- name: ClaimDoseOutcomeReminders :many
-- Marks acute doses whose "did it help?" push is due and returns them with
-- their medication label. A dose qualifies once: it was taken in the window,
-- has no outcome yet, its medication is acute, the user has every consent,
-- has not turned the reminder off (no settings row means on) and has a device.
WITH claimed AS (
  UPDATE acute_doses SET outcome_reminder_sent_at = @sent_at
  WHERE acute_doses.id IN (
    SELECT d.id FROM acute_doses d
    INNER JOIN user_medications m ON d.medication_id = m.id AND m.user_id = d.user_id
    WHERE d.outcome_reminder_sent_at IS NULL
      AND d.taken_at <= @due_before AND d.taken_at > @not_before
      AND m.is_acute = true
      AND NOT EXISTS (SELECT 1 FROM dose_outcomes o WHERE o.dose_id = d.id)
      AND COALESCE((SELECT s.acute_outcome_reminder_enabled FROM user_outcome_settings s WHERE s.user_id = d.user_id), true)
      AND EXISTS (SELECT 1 FROM push_subscription p WHERE p.user_id = d.user_id)
      AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = d.user_id AND c.withdrawn_at IS NULL
        AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
    ORDER BY d.taken_at
    LIMIT @lim
    FOR UPDATE OF d SKIP LOCKED)
  RETURNING acute_doses.id, acute_doses.user_id, acute_doses.medication_id, acute_doses.taken_at
)
SELECT c.id, c.user_id, c.taken_at, m.custom_name, mc.canonical_name
FROM claimed c
INNER JOIN user_medications m ON c.medication_id = m.id
LEFT JOIN medications_catalog mc ON m.catalog_medication_id = mc.id
ORDER BY c.taken_at;

-- name: MohAlertCandidates :many
-- Users whose medication-overuse level may have changed: anyone with an acute
-- dose since @since, and anyone whose last told level is not ok (it may need
-- to fall back). No settings row means the alert is on and the level is ok.
SELECT u.id AS user_id,
  COALESCE(s.moh_alert_level, 'ok')::text AS level,
  COALESCE(s.moh_alert_enabled, true)::bool AS enabled,
  EXISTS (SELECT 1 FROM push_subscription p WHERE p.user_id = u.id)::bool AS has_device,
  ((SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = u.id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3)::bool AS has_consent
FROM "user" u
LEFT JOIN user_outcome_settings s ON s.user_id = u.id
WHERE COALESCE(s.moh_alert_level, 'ok') <> 'ok'
  OR EXISTS (SELECT 1 FROM acute_doses d INNER JOIN user_medications m ON d.medication_id = m.id
    WHERE d.user_id = u.id AND m.is_acute = true AND d.taken_at >= @since)
ORDER BY u.id;

-- name: ClaimMohAlertLevel :many
-- Moves the user's told level from @previous to @level. Returns a row only
-- when this call made the change, so an alert is sent once per rise.
INSERT INTO user_outcome_settings (user_id, preferred_window_days, moh_alert_level, moh_alert_notified_at)
VALUES (@user_id, 28, @level, sqlc.narg(notified_at))
ON CONFLICT (user_id) DO UPDATE SET moh_alert_level = EXCLUDED.moh_alert_level,
  moh_alert_notified_at = COALESCE(EXCLUDED.moh_alert_notified_at, user_outcome_settings.moh_alert_notified_at),
  updated_at = now()
WHERE user_outcome_settings.moh_alert_level = @previous
RETURNING user_id;

-- name: MonthlySummaryCandidates :many
-- Users who may be due the monthly summary push: the switch is on (no
-- settings row means on), they have a device and consent, they have not been
-- sent the summary for @month (the latest month any timezone has finished)
-- or later, and they logged a diary day since @since.
SELECT u.id AS user_id, s.monthly_summary_sent_month AS sent_month
FROM "user" u
LEFT JOIN user_outcome_settings s ON s.user_id = u.id
WHERE COALESCE(s.monthly_summary_enabled, true)
  AND (s.monthly_summary_sent_month IS NULL OR s.monthly_summary_sent_month < @month::text)
  AND EXISTS (SELECT 1 FROM push_subscription p WHERE p.user_id = u.id)
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = u.id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
  AND EXISTS (SELECT 1 FROM daily_diary_entry d WHERE d.user_id = u.id AND d.local_date >= @since::date)
ORDER BY u.id;

-- name: ClaimMonthlySummary :many
-- Records that the summary for @month is being sent; returns no row when an
-- overlapping run already claimed it.
INSERT INTO user_outcome_settings (user_id, preferred_window_days, monthly_summary_sent_month)
VALUES (@user_id, 28, @month::text)
ON CONFLICT (user_id) DO UPDATE SET monthly_summary_sent_month = EXCLUDED.monthly_summary_sent_month, updated_at = now()
WHERE user_outcome_settings.monthly_summary_sent_month IS NULL OR user_outcome_settings.monthly_summary_sent_month < EXCLUDED.monthly_summary_sent_month
RETURNING user_id;

-- name: WeeklyRecapCandidates :many
-- Users who may be due the weekly recap push: the switch is on (no settings
-- row means on), they have a device and consent, they have not been sent the
-- recap for @week (the latest week any timezone has finished) or later, and
-- they logged a diary day since @since.
SELECT u.id AS user_id, s.weekly_recap_sent_week AS sent_week
FROM "user" u
LEFT JOIN user_outcome_settings s ON s.user_id = u.id
WHERE COALESCE(s.weekly_recap_enabled, true)
  AND (s.weekly_recap_sent_week IS NULL OR s.weekly_recap_sent_week < @week::text)
  AND EXISTS (SELECT 1 FROM push_subscription p WHERE p.user_id = u.id)
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = u.id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
  AND EXISTS (SELECT 1 FROM daily_diary_entry d WHERE d.user_id = u.id AND d.local_date >= @since::date)
ORDER BY u.id;

-- name: ClaimWeeklyRecap :many
-- Records that the recap for @week is being sent; returns no row when an
-- overlapping run already claimed it.
INSERT INTO user_outcome_settings (user_id, preferred_window_days, weekly_recap_sent_week)
VALUES (@user_id, 28, @week::text)
ON CONFLICT (user_id) DO UPDATE SET weekly_recap_sent_week = EXCLUDED.weekly_recap_sent_week, updated_at = now()
WHERE user_outcome_settings.weekly_recap_sent_week IS NULL OR user_outcome_settings.weekly_recap_sent_week < EXCLUDED.weekly_recap_sent_week
RETURNING user_id;

-- name: DiaryReminderCandidates :many
-- Users with the daily diary reminder on, a push device and consent. Whether
-- it is due (time, today blank, no attack, back-off) is decided per user.
SELECT s.user_id, s.diary_reminder_time AS reminder_time, s.diary_reminder_sent_date AS sent_date,
  s.diary_reminder_ignored AS ignored
FROM user_outcome_settings s
WHERE s.diary_reminder_enabled
  AND EXISTS (SELECT 1 FROM push_subscription p WHERE p.user_id = s.user_id)
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = s.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
ORDER BY s.user_id;

-- name: ClaimDiaryReminder :many
-- Records that today's reminder is being sent; returns no row when an
-- overlapping run already sent one today.
UPDATE user_outcome_settings
SET diary_reminder_sent_date = @today::text, diary_reminder_ignored = @ignored, updated_at = now()
WHERE user_id = @user_id AND (diary_reminder_sent_date IS NULL OR diary_reminder_sent_date < @today::text)
RETURNING user_id;

-- name: DoseReturnCandidates :many
-- Doses that helped, taken in the window, not yet asked about "did the pain
-- come back?". A later acute dose means the pain is already accounted for, so
-- only the last dose qualifies. The local time of day is checked per user.
SELECT d.id, d.user_id, m.custom_name, mc.canonical_name
FROM acute_doses d
INNER JOIN user_medications m ON d.medication_id = m.id AND m.user_id = d.user_id
INNER JOIN dose_outcomes o ON o.dose_id = d.id
LEFT JOIN medications_catalog mc ON m.catalog_medication_id = mc.id
WHERE d.return_reminder_sent_at IS NULL
  AND d.taken_at <= @due_before AND d.taken_at > @not_before
  AND m.is_acute = true
  AND o.helped = 'yes' AND o.returned_within_24h IS NULL
  AND NOT EXISTS (SELECT 1 FROM acute_doses l INNER JOIN user_medications lm ON l.medication_id = lm.id
    WHERE l.user_id = d.user_id AND lm.is_acute = true AND (l.taken_at, l.id) > (d.taken_at, d.id))
  AND COALESCE((SELECT s.acute_outcome_reminder_enabled FROM user_outcome_settings s WHERE s.user_id = d.user_id), true)
  AND EXISTS (SELECT 1 FROM push_subscription p WHERE p.user_id = d.user_id)
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = d.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
ORDER BY d.taken_at
LIMIT @lim;

-- name: ClaimDoseReturn :execrows
-- Marks the "did the pain come back?" push of a dose as sent; 0 rows when an
-- overlapping run already claimed it.
UPDATE acute_doses SET return_reminder_sent_at = @sent_at WHERE id = @id AND return_reminder_sent_at IS NULL;
