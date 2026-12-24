package backup

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"time"

	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"

	"github.com/denysovkos/migraine.club/internal/config"
)

const (
	nameLayout = "2006-01-02T15-04-05Z"
	nameSuffix = ".tar.age"
)

// Target is where backups go: a folder, or a bucket of any S3-compatible
// storage, and the age public key they are encrypted to.
type Target struct {
	config.BackupTarget
	Transport http.RoundTripper // for tests
}

// Configured reports whether backups are set up at all.
func (t Target) Configured() bool {
	return t.Dir != "" || t.Recipient != "" || t.bucketSet()
}

func (t Target) bucketSet() bool {
	return t.Endpoint != "" || t.Bucket != "" || t.AccessKeyID != "" || t.SecretKey != ""
}

func (t Target) client() (*minio.Client, error) {
	for name, v := range map[string]string{
		"BACKUP_S3_ENDPOINT": t.Endpoint, "BACKUP_S3_BUCKET": t.Bucket, "BACKUP_S3_ACCESS_KEY_ID": t.AccessKeyID,
		"BACKUP_S3_SECRET_ACCESS_KEY": t.SecretKey, "BACKUP_AGE_RECIPIENT": t.Recipient,
	} {
		if v == "" {
			return nil, fmt.Errorf("%s is not set", name)
		}
	}
	u, err := url.Parse(t.Endpoint)
	if err != nil || u.Host == "" || (u.Scheme != "https" && u.Hostname() != "127.0.0.1") {
		return nil, errors.New("BACKUP_S3_ENDPOINT must be an https:// URL")
	}
	return minio.New(u.Host, &minio.Options{
		Creds:        credentials.NewStaticV4(t.AccessKeyID, t.SecretKey, ""),
		Secure:       u.Scheme == "https",
		Region:       t.Region,
		BucketLookup: minio.BucketLookupPath,
		Transport:    t.Transport,
	})
}

// Run writes a backup and stores it. Its name is the time, so a backup never
// replaces another one.
func Run(ctx context.Context, pool db.DB, filesDir string, t Target, now time.Time) (Summary, int64, error) {
	if t.Dir != "" {
		return t.save(ctx, pool, filesDir, now)
	}
	client, err := t.client()
	if err != nil {
		return Summary{}, 0, err
	}
	// A file rather than memory; it only ever holds the encrypted backup.
	f, err := os.CreateTemp("", "backup-*.tar.age")
	if err != nil {
		return Summary{}, 0, err
	}
	defer func() {
		_ = f.Close()
		_ = os.Remove(f.Name())
	}()
	sum, err := Write(ctx, pool, filesDir, "", t.Recipient, now, f)
	if err != nil {
		return Summary{}, 0, err
	}
	size, err := f.Seek(0, io.SeekCurrent)
	if err != nil {
		return Summary{}, 0, err
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return Summary{}, 0, err
	}
	if _, err := client.PutObject(ctx, t.Bucket, fileName(now), f, size, minio.PutObjectOptions{
		ContentType: "application/octet-stream", DisableMultipart: true,
	}); err != nil {
		return Summary{}, 0, fmt.Errorf("upload: %w", err)
	}
	return sum, size, nil
}

func fileName(now time.Time) string { return now.UTC().Format(nameLayout) + nameSuffix }
