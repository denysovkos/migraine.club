// Package accountdeletion erases everything a user owns, for
// DELETE /api/user/delete-account (GDPR Art. 17).
//
// No table has a foreign key to "user", so nothing cascades: every
// user-scoped table must be listed here. The list is dataexport.Tables (what
// the user can download) plus NotExported (server-side bookkeeping the export
// leaves out), so export and deletion cannot drift apart. A test fails when
// the schema gains a user-owned table that is in neither list.
package accountdeletion

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/dataexport"
)

// NotExported lists user-scoped tables the data export leaves out: caches
// and request bookkeeping derived from data the export already contains.
var NotExported = []dataexport.Spec{
	{Table: "insights_cache", Owner: "user_id"},
	{Table: "idempotent_request", Owner: "user_id"},
}

// consentTable is kept, withdrawn and stripped of the IP address and user
// agent, as proof of what the user consented to and when (Art. 7(1),
// Art. 17(3)(e)).
const consentTable = "user_consent"

// Specs is every user-scoped table, in deletion order: "user" last.
func Specs() []dataexport.Spec {
	var out []dataexport.Spec
	var userSpec *dataexport.Spec
	for _, s := range append(append([]dataexport.Spec{}, dataexport.Tables...), NotExported...) {
		if s.Table == "user" {
			userSpec = &s
			continue
		}
		out = append(out, s)
	}
	if userSpec != nil {
		out = append(out, *userSpec)
	}
	return out
}

func quoteIdent(s string) string { return `"` + strings.ReplaceAll(s, `"`, `""`) + `"` }

// Statement is the SQL run for one table; $1 is the user id, $2 now.
func Statement(s dataexport.Spec) string {
	if s.Table == consentTable {
		return `UPDATE user_consent SET withdrawn_at = COALESCE(withdrawn_at, $2), ip_address = NULL, user_agent = NULL, updated_at = $2 WHERE user_id = $1`
	}
	return "DELETE FROM " + quoteIdent(s.Table) + " WHERE " + quoteIdent(s.Owner) + " = $1"
}

// Result counts what was removed.
type Result struct {
	Rows  map[string]int64
	Files int
}

// Beginner starts the transaction the deletion runs in.
type Beginner interface {
	Begin(ctx context.Context) (pgx.Tx, error)
}

// Delete removes every row uid owns in one transaction, then the uploaded
// doctor-verification documents under storagePath (when set). File removal
// failures are logged, not returned: the rows pointing at them are gone.
func Delete(ctx context.Context, db Beginner, log *slog.Logger, uid string, now time.Time, storagePath string) (Result, error) {
	res := Result{Rows: map[string]int64{}}
	tx, err := db.Begin(ctx)
	if err != nil {
		return res, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	type file struct{ appID, rel string }
	var files []file
	appIDs := map[string]bool{}
	rows, err := tx.Query(ctx, `SELECT a.id::text, f.relative_path FROM doctor_verification_application a
		LEFT JOIN doctor_verification_file f ON f.application_id = a.id WHERE a.user_id = $1`, uid)
	if err != nil {
		return res, err
	}
	for rows.Next() {
		var appID string
		var rel *string
		if err := rows.Scan(&appID, &rel); err != nil {
			rows.Close()
			return res, err
		}
		appIDs[appID] = true
		if rel != nil {
			files = append(files, file{appID, *rel})
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return res, err
	}

	tag, err := tx.Exec(ctx, `DELETE FROM doctor_verification_file WHERE application_id IN
		(SELECT id FROM doctor_verification_application WHERE user_id = $1)`, uid)
	if err != nil {
		return res, fmt.Errorf("doctor_verification_file: %w", err)
	}
	res.Rows["doctor_verification_file"] = tag.RowsAffected()
	stamp := jsontime.New(now)
	for _, s := range Specs() {
		sql := Statement(s)
		args := []any{uid}
		if s.Table == consentTable {
			args = append(args, stamp)
		}
		tag, err := tx.Exec(ctx, sql, args...)
		if err != nil {
			return res, fmt.Errorf("%s: %w", s.Table, err)
		}
		res.Rows[s.Table] = tag.RowsAffected()
	}
	if err := tx.Commit(ctx); err != nil {
		return res, err
	}

	if storagePath == "" {
		if len(appIDs) > 0 {
			log.Error("Doctor verification files not removed: FILES_STORAGE_PATH is not set", "userId", uid, "applications", len(appIDs))
		}
		return res, nil
	}
	root := filepath.Clean(storagePath)
	inside := func(p string) bool {
		rel, err := filepath.Rel(root, p)
		return err == nil && rel != "." && !strings.HasPrefix(rel, "..")
	}
	for _, f := range files {
		p := filepath.Join(root, f.rel)
		if !inside(p) {
			log.Error("Doctor verification file path escapes storage", "userId", uid, "applicationId", f.appID)
			continue
		}
		if err := os.Remove(p); err == nil {
			res.Files++
		} else if !errors.Is(err, os.ErrNotExist) {
			log.Error("Failed to remove doctor verification file", "userId", uid, "applicationId", f.appID, "error", err)
		}
	}
	for appID := range appIDs {
		if _, err := uuid.Parse(appID); err != nil {
			continue
		}
		if err := os.RemoveAll(filepath.Join(root, "doctor-verification", appID)); err != nil {
			log.Error("Failed to remove doctor verification folder", "userId", uid, "applicationId", appID, "error", err)
		}
	}
	return res, nil
}
