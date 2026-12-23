-- Two roles the app works as. app_system may read and write every row but not
-- change the schema: background jobs, the community, doctors and staff.
-- app_user only sees the rows of the user named in app.user_id: every other
-- request of a signed-in user (see internal/db/scope.go). Neither can log in;
-- the login role of DATABASE_URL switches to app_user per transaction.
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_system', 'app_user'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
      BEGIN
        EXECUTE format('CREATE ROLE %I NOLOGIN', r);
      EXCEPTION WHEN duplicate_object OR unique_violation THEN
        NULL; -- roles belong to the whole server, another database was faster
      END;
    END IF;
    IF NOT pg_has_role(current_user, r, 'SET') THEN
      EXECUTE format('GRANT %I TO %I WITH INHERIT FALSE, SET TRUE', r, current_user);
    END IF;
  END LOOP;
END $$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO app_system, app_user;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_system, app_user;--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_system, app_user;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_system, app_user;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_system, app_user;--> statement-breakpoint
-- The backup records which migration it was made at.
GRANT USAGE ON SCHEMA drizzle TO app_system;--> statement-breakpoint
GRANT SELECT ON drizzle.__drizzle_migrations TO app_system;--> statement-breakpoint
-- Tables without an owner column that only app_system needs.
REVOKE ALL ON staff_audit_log, cron_run_lock, doctor_verification_file, community_post, community_comment, community_report FROM app_user;--> statement-breakpoint
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT c.relname, a.attname FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND NOT a.attisdropped
      AND a.attname = CASE WHEN c.relname = 'user' THEN 'id' ELSE 'user_id' END
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.relname);
    EXECUTE format('CREATE POLICY app_system_all ON %I TO app_system USING (true) WITH CHECK (true)', t.relname);
    EXECUTE format('CREATE POLICY app_user_own ON %I TO app_user USING (%I = (SELECT current_setting(''app.user_id'', true))) WITH CHECK (%2$I = (SELECT current_setting(''app.user_id'', true)))', t.relname, t.attname);
  END LOOP;
END $$;
