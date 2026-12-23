# Database roles

Row-level security keeps one user's request away from every other user's rows, also when a query forgets its `user_id` filter.

| Role | Used for | Sees |
| --- | --- | --- |
| the owner | migrations, restores, and everything below until the steps at the end are done | everything |
| `app_system` | background jobs, community, doctor and staff pages, public report links | all rows, no schema changes |
| `app_user` | every other request of a signed-in user, and AI assistant calls | only rows of the user in `app.user_id` |

Migration `0065_row_level_security.sql` creates both roles and the policies. The server switches to `app_user` in the transaction of each query (`apps/server/internal/db/scope.go`), so it works through a transaction pooler. Which routes may cross users is a short list in `apps/server/internal/app/scope.go`. A route that is not listed is restricted.

## Adding a table

With a `user_id` column:

```sql
ALTER TABLE my_table ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_system_all ON my_table TO app_system USING (true) WITH CHECK (true);
CREATE POLICY app_user_own ON my_table TO app_user
  USING (user_id = (SELECT current_setting('app.user_id', true)))
  WITH CHECK (user_id = (SELECT current_setting('app.user_id', true)));
```

Without one: `REVOKE ALL ON my_table FROM app_user`, or add it to the list of shared tables in `scope_test.go` if it holds nothing personal. `TestEveryTableIsIsolated` fails until one of these is done.

## Running the app without owner rights

Until this is done, the server signs in as the owner and uses `app_user` for users' requests. Afterwards it cannot change or drop tables at all.

1. As the owner, with a long random password:

   ```sql
   CREATE ROLE migraine_web LOGIN PASSWORD '…';
   GRANT app_system TO migraine_web WITH INHERIT TRUE;
   GRANT app_user TO migraine_web WITH INHERIT FALSE, SET TRUE;
   ```

   On Neon use SQL, not the console: roles made in the console join `neon_superuser` and bypass row-level security.
2. Set `MIGRATION_DATABASE_URL` to the current `DATABASE_URL`.
3. Set `DATABASE_URL` to the same address with `migraine_web` and its password, and deploy.

To go back, set `DATABASE_URL` to the owner's address again.
