-- name: GetEmailPreference :many
SELECT monthly_summary, locale, show_numbers, suppressed_at, suppressed_reason
FROM email_preference WHERE user_id = @user_id;

-- name: SetEmailPreference :one
-- Saves the settings. Subscribing (@monthly_summary true when it was not)
-- clears a suppression: the user asked for email again. Returns whether the
-- subscription changed, for the consent record.
WITH prev AS (SELECT monthly_summary FROM email_preference WHERE user_id = @user_id)
INSERT INTO email_preference (user_id, monthly_summary, locale, show_numbers)
VALUES (@user_id, @monthly_summary, sqlc.narg(locale), @show_numbers)
ON CONFLICT (user_id) DO UPDATE SET
  monthly_summary = EXCLUDED.monthly_summary,
  locale = EXCLUDED.locale,
  show_numbers = EXCLUDED.show_numbers,
  suppressed_at = CASE WHEN EXCLUDED.monthly_summary AND NOT email_preference.monthly_summary THEN NULL ELSE email_preference.suppressed_at END,
  suppressed_reason = CASE WHEN EXCLUDED.monthly_summary AND NOT email_preference.monthly_summary THEN NULL ELSE email_preference.suppressed_reason END,
  updated_at = now()
RETURNING (COALESCE((SELECT monthly_summary FROM prev), false) <> monthly_summary)::boolean AS changed;

-- name: UnsubscribeEmail :many
-- Turns the monthly summary email off; returns a row only when it was on.
UPDATE email_preference SET monthly_summary = false, updated_at = now()
WHERE user_id = @user_id AND monthly_summary
RETURNING user_id;

-- name: InsertEmailConsentEvent :exec
INSERT INTO email_consent_event (user_id, topic, subscribed, source)
VALUES (@user_id, @topic, @subscribed, @source);

-- name: SuppressEmailByProviderID :many
-- Stops email to the user an email went to, after Resend reported a bounce,
-- a complaint or a suppression for it: they are unsubscribed, and subscribing
-- again clears the suppression.
INSERT INTO email_preference (user_id, monthly_summary, suppressed_at, suppressed_reason)
SELECT s.user_id, false, now(), @reason::text FROM email_send s WHERE s.provider_id = @provider_id::text
ON CONFLICT (user_id) DO UPDATE SET monthly_summary = false, suppressed_at = EXCLUDED.suppressed_at,
  suppressed_reason = EXCLUDED.suppressed_reason, updated_at = now()
RETURNING user_id;

-- name: MonthlySummaryEmailCandidates :many
-- Users who may be due the monthly summary email: subscribed and not
-- suppressed, with consent, a diary day since @since, and no summary email
-- for @month (the latest month any timezone has finished) or later.
SELECT u.id AS user_id, u.preferred_language, e.locale, e.show_numbers,
  COALESCE((SELECT max(s.period_key) FROM email_send s WHERE s.user_id = u.id AND s.kind = 'monthly_summary'), '')::text AS sent_month
FROM "user" u
JOIN email_preference e ON e.user_id = u.id
WHERE e.monthly_summary AND e.suppressed_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM email_send s WHERE s.user_id = u.id AND s.kind = 'monthly_summary' AND s.period_key >= @month::text)
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = u.id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
  AND EXISTS (SELECT 1 FROM daily_diary_entry d WHERE d.user_id = u.id AND d.local_date >= @since::date)
ORDER BY u.id;

-- name: ClaimEmailSend :many
-- Claims one email; returns no row when it was already claimed.
INSERT INTO email_send (user_id, kind, period_key)
VALUES (@user_id, @kind, @period_key)
ON CONFLICT (user_id, kind, period_key) DO NOTHING
RETURNING id;

-- name: MarkEmailSent :exec
UPDATE email_send SET status = 'sent', provider_id = @provider_id, updated_at = now() WHERE id = @id;

-- name: ReleaseEmailSend :exec
-- Gives a claim back after the send failed, so a later run tries again (the
-- retry reuses no id, and Resend's idempotency key is per claim).
DELETE FROM email_send WHERE id = @id AND status = 'sending';

-- name: CountEmailsSince :one
SELECT count(*)::int FROM email_send WHERE created_at >= @since;
