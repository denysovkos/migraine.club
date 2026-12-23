package server

import (
	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/api/accesslog"
	"github.com/denysovkos/migraine.club/internal/api/actionplan"
	"github.com/denysovkos/migraine.club/internal/api/adminstats"
	"github.com/denysovkos/migraine.club/internal/api/alerts"
	"github.com/denysovkos/migraine.club/internal/api/blog"
	"github.com/denysovkos/migraine.club/internal/api/community"
	"github.com/denysovkos/migraine.club/internal/api/cron"
	"github.com/denysovkos/migraine.club/internal/api/cycle"
	"github.com/denysovkos/migraine.club/internal/api/devicetreatment"
	"github.com/denysovkos/migraine.club/internal/api/diary"
	"github.com/denysovkos/migraine.club/internal/api/doctors"
	"github.com/denysovkos/migraine.club/internal/api/emailapi"
	"github.com/denysovkos/migraine.club/internal/api/episodes"
	"github.com/denysovkos/migraine.club/internal/api/factors"
	"github.com/denysovkos/migraine.club/internal/api/followup"
	"github.com/denysovkos/migraine.club/internal/api/imports"
	"github.com/denysovkos/migraine.club/internal/api/insights"
	"github.com/denysovkos/migraine.club/internal/api/intake"
	"github.com/denysovkos/migraine.club/internal/api/mcpapi"
	"github.com/denysovkos/migraine.club/internal/api/meds"
	"github.com/denysovkos/migraine.club/internal/api/milestones"
	"github.com/denysovkos/migraine.club/internal/api/outcomes"
	"github.com/denysovkos/migraine.club/internal/api/preventives"
	"github.com/denysovkos/migraine.club/internal/api/prodrome"
	"github.com/denysovkos/migraine.club/internal/api/programs"
	pushapi "github.com/denysovkos/migraine.club/internal/api/push"
	"github.com/denysovkos/migraine.club/internal/api/questionnaires"
	"github.com/denysovkos/migraine.club/internal/api/quests"
	"github.com/denysovkos/migraine.club/internal/api/recap"
	"github.com/denysovkos/migraine.club/internal/api/reports"
	"github.com/denysovkos/migraine.club/internal/api/share"
	"github.com/denysovkos/migraine.club/internal/api/streak"
	"github.com/denysovkos/migraine.club/internal/api/supply"
	"github.com/denysovkos/migraine.club/internal/api/treatments"
	"github.com/denysovkos/migraine.club/internal/api/user"
	"github.com/denysovkos/migraine.club/internal/api/weather"
	"github.com/denysovkos/migraine.club/internal/api/weathersensitivity"
	"github.com/denysovkos/migraine.club/internal/app"
)

// mountAPI registers every ported API route.
func mountAPI(r chi.Router, d *app.Deps) {
	user.Mount(r, d)
	weather.Mount(r, d)
	episodes.Mount(r, d)
	diary.Mount(r, d)
	streak.Mount(r, d)
	recap.Mount(r, d)
	milestones.Mount(r, d)
	quests.Mount(r, d)
	treatments.Mount(r, d)
	prodrome.Mount(r, d)
	devicetreatment.Mount(r, d)
	meds.Mount(r, d)
	factors.Mount(r, d)
	cycle.Mount(r, d)
	preventives.Mount(r, d)
	intake.Mount(r, d)
	questionnaires.Mount(r, d)
	outcomes.Mount(r, d)
	insights.Mount(r, d)
	programs.Mount(r, d)
	reports.Mount(r, d)
	alerts.Mount(r, d)
	share.Mount(r, d)
	community.Mount(r, d)
	doctors.Mount(r, d)
	pushapi.Mount(r, d)
	cron.Mount(r, d)
	mcpapi.Mount(r, d)
	blog.Mount(r, d)
	imports.Mount(r, d)
	actionplan.Mount(r, d)
	supply.Mount(r, d)
	followup.Mount(r, d)
	weathersensitivity.Mount(r, d)
	emailapi.Mount(r, d)
	accesslog.Mount(r, d)
	adminstats.Mount(r, d)
}
