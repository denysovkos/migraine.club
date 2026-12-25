package backup

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/denysovkos/migraine.club/internal/db"
)

const (
	// keepFor is how long a backup stays in the folder. The host's snapshots
	// of the disk live 7 days longer, and the privacy policy promises that
	// deleted data has left every backup after 30 days.
	keepFor = 21 * 24 * time.Hour
	// every is less than a day, so that a daily backup never slips to the
	// next run of a job that runs every few hours.
	every      = 20 * time.Hour
	partPrefix = ".part-"
)

// save writes a backup into the folder. It gets its name once it is complete.
func (t Target) save(ctx context.Context, pool db.DB, filesDir string, now time.Time) (Summary, int64, error) {
	if t.bucketSet() {
		return Summary{}, 0, errors.New("set either BACKUP_DIR or BACKUP_S3_*, not both")
	}
	if t.Recipient == "" {
		return Summary{}, 0, errors.New("BACKUP_AGE_RECIPIENT is not set")
	}
	if err := os.MkdirAll(t.Dir, 0o700); err != nil {
		return Summary{}, 0, err
	}
	f, err := os.CreateTemp(t.Dir, partPrefix+"*")
	if err != nil {
		return Summary{}, 0, err
	}
	defer func() {
		_ = f.Close()
		_ = os.Remove(f.Name())
	}()
	sum, err := Write(ctx, pool, filesDir, t.Dir, t.Recipient, now, f)
	if err != nil {
		return Summary{}, 0, err
	}
	size, err := f.Seek(0, io.SeekCurrent)
	if err != nil {
		return Summary{}, 0, err
	}
	if err := errors.Join(f.Sync(), f.Close()); err != nil {
		return Summary{}, 0, err
	}
	return sum, size, os.Rename(f.Name(), filepath.Join(t.Dir, fileName(now)))
}

// Daily keeps the folder up to date: it removes backups that are too old and
// adds one if there is none from today. It does nothing for a bucket, which
// has its own lifecycle rule and job. A failure is logged and retried by the
// next run.
func Daily(ctx context.Context, pool db.DB, filesDir string, t Target, now time.Time, log *slog.Logger) {
	if t.Dir == "" {
		return
	}
	newest, err := prune(t.Dir, now)
	if err != nil {
		log.Error("Could not remove old backups", "error", err)
	}
	if now.Sub(newest) < every {
		return
	}
	sum, size, err := Run(ctx, pool, filesDir, t, now)
	if err != nil {
		log.Error("Backup failed", "error", err)
		return
	}
	log.Info("Backup saved", "tables", sum.Tables, "rows", sum.Rows, "files", sum.Files, "bytes", size)
}

// prune removes backups older than keepFor and what a crash left behind, and
// returns the time of the newest backup. Other files are left alone.
func prune(dir string, now time.Time) (newest time.Time, err error) {
	entries, err := os.ReadDir(dir)
	if errors.Is(err, os.ErrNotExist) {
		return newest, nil
	}
	if err != nil {
		return newest, err
	}
	var errs []error
	for _, e := range entries {
		at, old := time.Time{}, false
		if name, ok := strings.CutSuffix(e.Name(), nameSuffix); ok {
			if at, err = time.Parse(nameLayout, name); err != nil {
				continue
			}
			old = now.Sub(at) > keepFor
		} else if strings.HasPrefix(e.Name(), partPrefix) {
			info, err := e.Info()
			old = err == nil && now.Sub(info.ModTime()) > every
		}
		if old {
			if err := os.Remove(filepath.Join(dir, e.Name())); err != nil {
				errs = append(errs, fmt.Errorf("remove %s: %w", e.Name(), err))
			}
			continue
		}
		if at.After(newest) {
			newest = at
		}
	}
	return newest, errors.Join(errs...)
}
