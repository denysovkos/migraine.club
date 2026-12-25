package cron

import (
	"context"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/api/emailapi"
	pushapi "github.com/denysovkos/migraine.club/internal/api/push"
	"github.com/denysovkos/migraine.club/internal/api/weather"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/cronjob"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/backup"
	"github.com/denysovkos/migraine.club/internal/service/insights"
	"github.com/denysovkos/migraine.club/internal/service/jobs"
	"github.com/denysovkos/migraine.club/internal/service/pressure"
	"github.com/denysovkos/migraine.club/internal/service/programs"
	"github.com/denysovkos/migraine.club/internal/service/retention"
	"github.com/denysovkos/migraine.club/internal/service/spaceweather"
)

// insightsWindowDays is WINDOW_DAYS of the insights cron.
const insightsWindowDays = 90

// Mount registers every /api/cron/* route.
func Mount(r chi.Router, d *app.Deps) {
	mailer := emailapi.NewService(d)
	base := jobs.Deps{Q: d.Q, Log: d.Log, Push: pushapi.NewService(d), Now: d.Clock}
	kp := &spaceweather.Repo{Q: d.Q, HTTP: d.HTTP, Log: d.Log}
	w := weather.NewWPI(d)
	risk := jobs.RiskDeps{Deps: base, WPI: w, KP: kp, Pressure: &pressure.Service{Q: d.Q, WPI: w, Now: d.Clock}}

	expired := retention.Service{Q: d.Q, Log: d.Log, Now: d.Clock, StoragePath: d.Cfg.FilesStoragePath}
	target := backup.Target{BackupTarget: d.Cfg.Backup}
	mount(r, d, Job{Name: "backup", Description: "Encrypted backup - runs daily", Disabled: !target.Configured(), Budget: 5 * time.Minute,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			// The scheduler hangs up after 30 seconds; the backup goes on.
			ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Minute)
			defer cancel()
			sum, size, err := backup.Run(ctx, d.Pool, d.Cfg.FilesStoragePath, target, d.Clock())
			if err != nil {
				return nil, err
			}
			return httpx.O("tables", sum.Tables, "rows", sum.Rows, "files", sum.Files, "bytes", size), nil
		}})
	mount(r, d, Job{Name: "daily-risk", Description: "Daily risk alert cron - runs every 4 hours",
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			// Runs here so that the scheduler needs no extra entry.
			expired.Run(ctx)
			copies, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Minute)
			backup.Daily(copies, d.Pool, d.Cfg.FilesStoragePath, target, d.Clock(), d.Log)
			cancel()
			res, err := risk.DailyRisk(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			p, err := risk.PressureAlerts(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			return res.Set("pressure", p), nil
		}})
	mount(r, d, Job{Name: "dose-outcome-reminders", Description: "Dose outcome reminder cron - runs hourly", RunOnGet: true,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			res, err := base.DoseOutcomeReminders(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			ret, err := base.DoseReturnReminders(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			warn, err := base.ProdromeFollowUps(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			dev, err := base.DeviceOutcomeReminders(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			return res.Set("return", ret).Set("prodrome", warn).Set("device", dev), nil
		}})
	mount(r, d, Job{Name: "moh-alerts", Description: "Medication-overuse alert cron - runs hourly", RunOnGet: true,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			return base.MohAlerts(ctx, d.Clock(), dl)
		}})
	mount(r, d, Job{Name: "monthly-summary", Description: "Monthly summary push and email cron - runs hourly", RunOnGet: true,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			res, err := base.MonthlySummaries(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			mail, err := base.MonthlySummaryEmails(ctx, mailer, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			return res.Set("email", mail), nil
		}})
	mount(r, d, Job{Name: "weekly-recap", Description: "Weekly recap push cron - runs hourly", RunOnGet: true,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			return base.WeeklyRecaps(ctx, d.Clock(), dl)
		}})
	mount(r, d, Job{Name: "insights", Description: "Insights cron - recomputes conservative within-person associations",
		Disabled: !d.Cfg.EnableInsights,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			return base.Insights(ctx, &insights.Service{Q: d.Q, Log: d.Log, Now: d.Clock}, insightsWindowDays, dl)
		}})
	mount(r, d, Job{Name: "medication-reminders", Description: "Medication and diary reminders cron - runs every 30 minutes", RunOnGet: true,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			res, err := base.MedicationReminders(ctx, dl)
			if err != nil {
				return nil, err
			}
			diary, err := base.DiaryReminders(ctx, d.Clock(), dl)
			if err != nil {
				return nil, err
			}
			return res.Set("diary", diary), nil
		}})
	mount(r, d, Job{Name: "programs-reminders", Description: "Programs reminders cron - runs every 5 minutes", RunOnGet: true,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			return base.ProgramsReminders(ctx, &programs.Service{Q: d.Q, Now: d.Clock}, dl)
		}})
	mount(r, d, Job{Name: "solar-activity", Description: "Solar activity sync cron - runs every 6 hours", Budget: 30 * time.Second,
		Run: func(ctx context.Context, _ *cronjob.Deadline, _ string) (*httpx.Object, error) {
			res, err := kp.SyncFromSources(ctx, d.Clock())
			if err != nil {
				return nil, err
			}
			return httpx.O("inserted", res.Inserted, "insertedBySource", res.InsertedBySource), nil
		}})
	mount(r, d, Job{Name: "stale-episode-reminder", Description: "Stale episode reminder cron - runs hourly",
		Disabled: !d.Cfg.EnableStaleEpisodeReminder, RunOnGet: true,
		Run: func(ctx context.Context, dl *cronjob.Deadline, _ string) (*httpx.Object, error) {
			return base.StaleEpisodes(ctx, d.Clock(), dl)
		}})
}
