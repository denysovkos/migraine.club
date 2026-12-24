# Backups and restoring

There are two independent copies of the database.

| Copy | Where | How often | Kept |
| --- | --- | --- | --- |
| Neon snapshots and point-in-time restore | Neon, same account as the database | Daily, plus the history window | 30 days (snapshots) |
| Encrypted backup | A folder on the server's disk (Render), or an S3-compatible bucket | Daily | 21 days in the folder, 30 days in a bucket |

The first is for mistakes: a bad migration, rows deleted by accident. The
second is for losing the Neon account or project itself. It also holds the
uploaded doctor documents (`FILES_STORAGE_PATH`).

The encrypted backup is a tar file encrypted with [age](https://age-encryption.org)
to a public key. The server only has the public key, so neither someone who
takes over the server nor the storage provider can read old backups. The
private key exists only where you keep it. **Without it, the backups are
worthless**, so keep two copies offline (a password manager and paper).

## Setting it up

1. On your own computer: `age-keygen -pq -o migraine-backup.key` (age 1.3 or newer; `-pq` makes a
   post-quantum key, the only kind accepted). It prints the
   public key (`age1pq1…`). Store the file as described above.
2. Set on the server:

   | Variable | Value |
   | --- | --- |
   | `BACKUP_DIR` | A folder on the persistent disk, such as `/var/data/backups` |
   | `BACKUP_AGE_RECIPIENT` | The public key, `age1pq1…` |

That is all. The `daily-risk` job, which runs every few hours, saves a backup
when the newest one is 20 hours old, and logs `Backup saved`. It deletes
backups after 21 days: Render keeps snapshots of the disk for 7 more days, and
the privacy policy promises that deleted data has left every backup after 30.

Someone who takes over the server can delete these copies, but not read them,
and Neon's snapshots remain. The doctor documents are on the same disk, so if
the disk itself is lost, only Render's snapshots have them.

### A bucket instead

To keep the copies away from the server, use a bucket and leave `BACKUP_DIR`
unset. The public key stays the same.

1. Create a private bucket in the EU (Cloudflare R2 with EU jurisdiction, for
   example) with a lifecycle rule that deletes objects after 30 days. That
   limit matters: the privacy policy says deleted data leaves the backups.
2. Create an access key for that bucket only, write-only if the provider offers it.
3. Set on the server:

   | Variable | Value |
   | --- | --- |
   | `BACKUP_S3_ENDPOINT` | `https://<account>.eu.r2.cloudflarestorage.com` |
   | `BACKUP_S3_REGION` | Optional, default `auto` (R2). AWS and others need theirs |
   | `BACKUP_S3_BUCKET` | The bucket |
   | `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | The access key |
   | `BACKUP_AGE_RECIPIENT` | The public key, `age1pq1…` |

4. Have the scheduler call `POST /api/cron/backup` once a day, with
   `x-cron-secret`. The scheduler may give up waiting; the backup carries on.
   Look for `Cron job completed` with `job: backup` in the log. With none of
   the variables set the job reports `skipped`; with some missing it fails and
   names the missing one.

## Restoring

Copy the newest file from the server first (Render: `scp` with the service's
SSH address), or download it from the bucket.

Restore into a **new, empty** database. The command refuses one that already
has accounts.

```sh
export DATABASE_URL=postgresql://…            # the new database
export FILES_STORAGE_PATH=./restored-files    # optional, for the uploads
read -rs BACKUP_AGE_IDENTITY && export BACKUP_AGE_IDENTITY   # AGE-SECRET-KEY-PQ-1…
cd apps/server && go run ./cmd/server restore ~/Downloads/2026-12-23T02-00-00Z.tar.age
```

It creates the schema as it was at the time of the backup, loads everything in
one transaction, checks the row counts against the backup's own list, and then
applies newer migrations. If anything is wrong, no rows are kept.

Afterwards:

1. **Delete accounts again that were deleted since the backup.** Compare with
   Clerk: an account in the database that Clerk no longer has must go.
2. Point `DATABASE_URL` on Render at the new database and deploy.
3. Copy the restored files to the disk.

## Testing it

CI restores a backup on every pull request (`internal/service/backup`): every
table is compared row for row. That proves the code, not your key or your
bucket. So twice a year, download the newest backup, restore it into a local
Postgres with the real key, open the app on it, then delete both. Write the
date here.

| Date | Backup | Result |
| --- | --- | --- |
