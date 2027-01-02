// Command server runs migraine.club: the API, the MCP endpoint, the cron
// endpoints and the web app, in one process.
//
// `server migrate` only applies pending database migrations and exits; the
// deploy runs it before the new version starts (render.yaml). `server restore
// <file>` loads a backup into an empty database (docs/BACKUPS.md).
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	_ "time/tzdata" // users' IANA zones must resolve in a minimal image

	blogapi "github.com/denysovkos/migraine.club/internal/api/blog"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/config"
	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/logx"
	"github.com/denysovkos/migraine.club/internal/server"
	"github.com/denysovkos/migraine.club/internal/service/backup"
	"github.com/denysovkos/migraine.club/internal/service/blog"
	"github.com/denysovkos/migraine.club/internal/spa"
	"github.com/denysovkos/migraine.club/migrations"
)

func main() {
	err := dropPrivileges(os.Getenv("RUN_AS_UID"), os.Getenv("FILES_STORAGE_PATH"), os.Getenv("BACKUP_DIR"))
	switch {
	case err != nil:
	case len(os.Args) < 2:
		err = run()
	case os.Args[1] == "migrate":
		ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
		defer stop()
		var n int
		if n, err = migrate(ctx, ownerURL()); err == nil {
			slog.Info("Database migrations applied", "applied", n)
		}
	case os.Args[1] == "restore" && len(os.Args) == 3:
		err = restore(os.Args[2])
	default:
		err = fmt.Errorf("unknown command %q (the commands are migrate and restore <file>)", os.Args[1])
	}
	if err != nil {
		slog.Error("server stopped", "error", err)
		os.Exit(1)
	}
}

// migrate applies pending migrations to the database at url. It needs only
// DATABASE_URL, not the rest of the server's configuration.
func migrate(ctx context.Context, url string) (int, error) {
	if url == "" {
		return 0, config.ErrNoDatabase
	}
	pool, err := db.NewPool(ctx, db.Options{URL: url, MaxConn: 1})
	if err != nil {
		return 0, err
	}
	defer pool.Close()
	return db.Migrate(ctx, pool, migrations.FS)
}

// restore loads the backup in file into the empty database at DATABASE_URL and
// its uploads into FILES_STORAGE_PATH, if that is set. BACKUP_AGE_IDENTITY is
// the private key.
func restore(file string) error {
	url := ownerURL()
	if url == "" {
		return config.ErrNoDatabase
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	f, err := os.Open(file)
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	pool, err := db.NewPool(ctx, db.Options{URL: url, MaxConn: 2})
	if err != nil {
		return err
	}
	defer pool.Close()
	sum, err := backup.Restore(ctx, pool, migrations.FS, os.Getenv("FILES_STORAGE_PATH"), os.Getenv("BACKUP_AGE_IDENTITY"), f)
	if err != nil {
		return err
	}
	slog.Info("Backup restored", "createdAt", sum.CreatedAt, "tables", sum.Tables, "rows", sum.Rows, "files", sum.Files)
	return nil
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	environment := "development"
	if os.Getenv("RENDER") != "" {
		environment = "production"
	}
	hub, flushSentry := logx.InitSentry(cfg.ServerSentryDSN, environment, os.Getenv("RENDER_GIT_COMMIT"))
	defer flushSentry()
	log := logx.New(cfg, hub)
	slog.SetDefault(log)

	if cfg.DatabaseURL == "" {
		return config.ErrNoDatabase
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := db.NewPool(ctx, db.Options{URL: cfg.DatabaseURL, MaxConn: cfg.DatabasePoolMax})
	if err != nil {
		return err
	}
	defer pool.Close()

	if cfg.RunMigrationsBoot {
		n, err := migrate(ctx, ownerURL())
		if err != nil {
			return err
		}
		log.Info("Database migrations applied", "applied", n)
	} else {
		log.Info("RUN_MIGRATIONS_ON_BOOT=false; skipping startup migrations")
	}

	clerk := auth.NewClerk(cfg.ClerkSecretKey, cfg.ClerkPublishableKey)
	var users auth.Users = clerk
	if cfg.E2EMockAuth {
		users = auth.MockUsers{}
	}
	scoped := db.NewScoped(pool)
	deps := &app.Deps{
		Cfg:   cfg,
		Pool:  scoped,
		Q:     q.New(scoped),
		Users: users,
		Clerk: clerk,
		Log:   log,
		HTTP:  &http.Client{Timeout: 30 * time.Second},
		Now:   time.Now,
	}

	opts := server.Options{}
	if dist := os.Getenv("SPA_DIST"); dist != "" {
		// The client build (apps/client/dist) serves every page.
		pages, err := spa.New(os.DirFS(dist), spa.Config{EnableInsights: cfg.EnableInsights})
		if err != nil {
			return err
		}
		// The blog's posts are known at runtime, not at build time.
		pages.HandleRedirect("/blog/:slug", blogapi.PostRedirect(deps, blog.Default()))
		pages.HandlePage("/blog/:slug", blogapi.PostPage(deps, blog.Default()))
		pages.HandleBody("/blog/:slug", blogapi.PostBody(deps, blog.Default()))
		pages.HandlePage("/blog", blogapi.IndexPage(deps, blog.Default()))
		pages.HandleBody("/blog", blogapi.IndexBody(deps, blog.Default()))
		pages.SetSitemap(blogapi.Sitemap(deps, blog.Default()))
		opts.Fallback = pages
	}

	srv := &http.Server{
		Addr:              net.JoinHostPort("", cfg.Port),
		Handler:           server.New(deps, opts),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
		BaseContext:       func(net.Listener) context.Context { return ctx },
	}

	errc := make(chan error, 1)
	go func() {
		log.Info("listening", "addr", srv.Addr)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 25*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}

// ownerURL signs in as the owner of the tables, for migrations and restores.
// It is only set when DATABASE_URL is a role that may read and write rows but
// not change the schema (docs/DATABASE_ROLES.md).
func ownerURL() string {
	if url := os.Getenv("MIGRATION_DATABASE_URL"); url != "" {
		return url
	}
	return os.Getenv("DATABASE_URL")
}
