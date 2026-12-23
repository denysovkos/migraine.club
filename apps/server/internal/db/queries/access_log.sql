-- name: InsertHealthAccess :exec
INSERT INTO health_access_log (user_id, event, actor_id, share_link_id, created_at)
VALUES (@user_id, @event, sqlc.narg('actor_id'), sqlc.narg('share_link_id'), @now);

-- name: PruneHealthAccess :exec
DELETE FROM health_access_log WHERE created_at < @before;

-- name: CountHealthAccess :one
-- Exports are counted per user, link openings per link and clinician
-- openings per clinician.
SELECT count(*) FROM health_access_log
WHERE event = @event AND created_at > @since
  AND CASE event
    WHEN 'share_opened' THEN share_link_id = sqlc.narg('share_link_id')
    WHEN 'exported' THEN user_id = @user_id
    ELSE actor_id = sqlc.narg('actor_id')
  END;

-- name: HealthAccessByDay :many
-- One line per event, link and UTC day. clinician_name is the name the doctor
-- was verified under. AI assistant calls come from their own audit table.
WITH entries AS (
  SELECT event, share_link_id, actor_id, created_at FROM health_access_log WHERE health_access_log.user_id = @user_id
  UNION ALL
  SELECT 'assistant', NULL::uuid, NULL::text, mcp_tool_call_audit.created_at AT TIME ZONE 'UTC'
  FROM mcp_tool_call_audit WHERE mcp_tool_call_audit.user_id = @user_id
    AND mcp_tool_call_audit.created_at AT TIME ZONE 'UTC' > @since::timestamptz
), days AS (
  SELECT event, share_link_id, actor_id, max(created_at)::timestamptz AS last_at, count(*)::int AS times
  FROM entries GROUP BY event, share_link_id, actor_id, (created_at AT TIME ZONE 'UTC')::date
)
SELECT d.event, d.last_at, d.times, COALESCE(l.label, l.recipient_name, '')::text AS link_name,
  COALESCE(c.full_name, '')::text AS clinician_name
FROM days d
LEFT JOIN doctor_share_link l ON l.id = d.share_link_id
LEFT JOIN LATERAL (
  SELECT a.full_name FROM doctor_verification_application a
  WHERE a.user_id = d.actor_id AND a.status = 'approved'
  ORDER BY a.reviewed_at DESC NULLS LAST LIMIT 1
) c ON true
ORDER BY d.last_at DESC LIMIT 50;

-- name: InsertStaffAction :exec
INSERT INTO staff_audit_log (actor_id, action, target_type, target_id, detail, created_at)
VALUES (@actor_id, @action, sqlc.narg('target_type'), sqlc.narg('target_id'), sqlc.narg('detail'), @now);

-- name: PruneStaffActions :exec
DELETE FROM staff_audit_log WHERE created_at < @before;

-- name: StaffActions :many
SELECT s.id, s.action, s.target_type, s.target_id, s.detail, s.created_at, s.actor_id,
  COALESCE(u.display_name, '')::text AS actor_name
FROM staff_audit_log s LEFT JOIN "user" u ON u.id = s.actor_id
ORDER BY s.created_at DESC, s.id LIMIT 200;
