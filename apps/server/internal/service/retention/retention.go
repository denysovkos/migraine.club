// Package retention deletes what the privacy policy says is only kept for a
// limited time and nothing else removes: ended consents after three years and
// doctors' documents 90 days after the decision.
package retention

import (
	"context"
	"errors"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"time"

	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
)

const keepDocumentDays = 90

// Service removes expired records.
type Service struct {
	Q           *q.Queries
	Log         *slog.Logger
	Now         func() time.Time
	StoragePath string
}

// Run deletes everything that is due. A failure is logged and retried by the
// next run.
func (s Service) Run(ctx context.Context) {
	ctx = db.AsSystem(ctx)
	if err := s.Q.PruneConsents(ctx, jsontime.New(s.Now())); err != nil {
		s.Log.Error("Could not remove old consent records", "error", err)
	}
	if s.StoragePath == "" {
		return
	}
	files, err := s.Q.ReviewedFilesBefore(ctx, jsontime.New(s.Now().AddDate(0, 0, -keepDocumentDays)))
	if err != nil {
		s.Log.Error("Could not list old verification documents", "error", err)
		return
	}
	for _, f := range files {
		// The row goes last, so a document that could not be deleted is tried again.
		if err := os.Remove(filepath.Join(s.StoragePath, f.RelativePath)); err != nil && !errors.Is(err, fs.ErrNotExist) {
			s.Log.Error("Could not delete old verification document", "error", err, "fileId", f.ID)
			continue
		}
		if err := s.Q.DeleteVerificationFile(ctx, f.ID); err != nil {
			s.Log.Error("Could not delete old verification document row", "error", err, "fileId", f.ID)
		}
	}
}
