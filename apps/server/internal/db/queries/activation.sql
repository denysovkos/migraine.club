-- name: ActivationBySource :many
-- Totals only, no ids leave this query. An entry is something the person
-- logged, dated by when it was logged, not by when it happened. Diary days the
-- server derives from attacks are not entries.
WITH account AS (
  SELECT u.id, u.created_at AS joined_at, u.signup_source FROM "user" u
  WHERE u.created_at >= @since::timestamp AND u.role NOT IN ('moderator', 'admin') AND NOT (u.id = ANY(@excluded::text[]))
), entry AS (
  SELECT user_id, created_at AS logged_at FROM episode
  UNION ALL SELECT user_id, created_at AS logged_at FROM daily_diary_entry WHERE created_from = 'user'
  UNION ALL SELECT user_id, created_at AS logged_at FROM acute_doses
  UNION ALL SELECT user_id, created_at AS logged_at FROM medication_intakes
  UNION ALL SELECT user_id, created_at AS logged_at FROM preventive_intake_event
  UNION ALL SELECT user_id, created_at AS logged_at FROM prodrome_log
  UNION ALL SELECT user_id, created_at AT TIME ZONE 'UTC' AS logged_at FROM factor_event
), activity AS (
  SELECT a.id, a.joined_at, a.signup_source,
    count(e.user_id) > 0 AS logged,
    count(*) FILTER (WHERE e.logged_at >= a.joined_at + interval '1 day' AND e.logged_at < a.joined_at + interval '7 days') > 0 AS returned,
    count(*) FILTER (WHERE e.logged_at >= a.joined_at + interval '21 days' AND e.logged_at < a.joined_at + interval '28 days') > 0 AS week4
  FROM account a LEFT JOIN entry e ON e.user_id = a.id
  GROUP BY a.id, a.joined_at, a.signup_source
)
SELECT signup_source,
  count(*)::int AS accounts,
  (count(*) FILTER (WHERE logged))::int AS first_entry,
  (count(*) FILTER (WHERE joined_at <= @week_ago::timestamp))::int AS return_eligible,
  (count(*) FILTER (WHERE joined_at <= @week_ago::timestamp AND returned))::int AS returned,
  (count(*) FILTER (WHERE joined_at <= @four_weeks_ago::timestamp))::int AS week4_eligible,
  (count(*) FILTER (WHERE joined_at <= @four_weeks_ago::timestamp AND week4))::int AS week4_active
FROM activity
GROUP BY signup_source
ORDER BY count(*) DESC, signup_source;
