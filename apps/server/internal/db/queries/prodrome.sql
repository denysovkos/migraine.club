-- name: ListProdromes :many
-- Warning signs logged since @since, newest first, with the start of the
-- first attack that followed within two days, if any.
SELECT p.id, p.felt_at, p.symptoms, p.pain_came,
  (SELECT min(COALESCE(e.onset_at, e.start_time)) FROM episode e
    WHERE e.user_id = p.user_id AND COALESCE(e.onset_at, e.start_time) >= p.felt_at
      AND COALESCE(e.onset_at, e.start_time) <= p.felt_at + interval '48 hours')::timestamp AS pain_at
FROM prodrome_log p
WHERE p.user_id = @user_id AND p.felt_at >= @since
ORDER BY p.felt_at DESC, p.id;

-- name: CreateProdrome :one
INSERT INTO prodrome_log (user_id, felt_at, symptoms) VALUES (@user_id, @felt_at, @symptoms) RETURNING id;

-- name: SetProdromeSigns :exec
UPDATE prodrome_log SET symptoms = @symptoms, felt_at = @felt_at, updated_at = now() WHERE user_id = @user_id AND id = @id;

-- name: GetProdrome :one
SELECT * FROM prodrome_log WHERE user_id = @user_id AND id = @id;

-- name: AnswerProdrome :exec
UPDATE prodrome_log SET pain_came = @pain_came::boolean, updated_at = now() WHERE user_id = @user_id AND id = @id;

-- name: DeleteProdrome :execrows
DELETE FROM prodrome_log WHERE user_id = @user_id AND id = @id;

-- name: ProdromeFollowUpCandidates :many
-- Unanswered warning signs from the window that no attack followed. The
-- local time of day is checked per user.
SELECT p.id, p.user_id FROM prodrome_log p
WHERE p.follow_up_sent_at IS NULL AND p.pain_came IS NULL
  AND p.felt_at <= @due_before AND p.felt_at > @not_before
  AND NOT EXISTS (SELECT 1 FROM episode e WHERE e.user_id = p.user_id AND COALESCE(e.onset_at, e.start_time) >= p.felt_at
    AND COALESCE(e.onset_at, e.start_time) <= p.felt_at + interval '48 hours')
  AND COALESCE((SELECT s.prodrome_follow_up_enabled FROM user_outcome_settings s WHERE s.user_id = p.user_id), true)
  AND EXISTS (SELECT 1 FROM push_subscription ps WHERE ps.user_id = p.user_id)
  AND (SELECT count(DISTINCT c.consent_type) FROM user_consent c WHERE c.user_id = p.user_id AND c.withdrawn_at IS NULL
    AND c.consent_type IN ('health_data', 'terms', 'privacy')) = 3
ORDER BY p.felt_at
LIMIT @lim;

-- name: ClaimProdromeFollowUp :execrows
UPDATE prodrome_log SET follow_up_sent_at = @sent_at, updated_at = now() WHERE id = @id AND follow_up_sent_at IS NULL;
