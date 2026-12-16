-- name: WeatherSensitivitySnapshotDays :many
-- The 24-hour pressure range on each day the app read the weather for this
-- user, from the daily snapshot each Weather Pain Index reading points at.
SELECT s.timestamp_local, w.delta_pressure
FROM weather_pain_index_snapshot s
JOIN weather_daily_snapshot w ON w.id = s.weather_snapshot_id
WHERE s.user_id = @user_id AND s.timestamp_local >= @since
ORDER BY s.timestamp_local;

-- name: WeatherSensitivityAttacks :many
-- Attack onsets in the window, with the pressure range stored on the attack
-- when it was logged (-1 when it has none).
SELECT COALESCE(onset_at, start_time)::timestamp AS onset,
  COALESCE((weather_context->>'deltaPressure')::float8, -1)::float8 AS delta_pressure
FROM episode
WHERE user_id = @user_id AND COALESCE(onset_at, start_time) >= @since
ORDER BY onset;
