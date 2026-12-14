-- name: AcquireCronLease :many
INSERT INTO cron_run_lock (job_name, run_id, locked_at, expires_at) VALUES (@job_name, @run_id, @now, @expires_at)
ON CONFLICT (job_name) DO UPDATE SET run_id = EXCLUDED.run_id, locked_at = EXCLUDED.locked_at, expires_at = EXCLUDED.expires_at
WHERE cron_run_lock.expires_at < @now
RETURNING run_id;

-- name: ReleaseCronLease :exec
-- '-infinity' rather than now(): the next run compares against its own clock
-- (milliseconds), which can read the same instant or a moment behind the
-- database's, and must still see the lease as free.
UPDATE cron_run_lock SET expires_at = '-infinity' WHERE job_name = @job_name AND run_id = @run_id;
