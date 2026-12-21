package meds

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/meds"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// mountDoseCheckIn registers the routes behind the "did it help?" push: the
// dose the check-in page asks about, the user's on/off switch for it, and the
// switch for the medication-overuse alert.
func mountDoseCheckIn(r chi.Router, h handlers) {
	r.Get("/api/acute-doses/{id}", h.getDose)
	r.Put("/api/acute-doses/{id}/return", h.putReturn)
	r.Get("/api/user/dose-checkin", h.getSwitch(doseCheckInSwitch))
	r.Put("/api/user/dose-checkin", h.putSwitch(doseCheckInSwitch))
	r.Get("/api/user/moh-alerts", h.getSwitch(mohAlertSwitch))
	r.Put("/api/user/moh-alerts", h.putSwitch(mohAlertSwitch))
	r.Get("/api/user/monthly-summary", h.getSwitch(monthlySummarySwitch))
	r.Put("/api/user/monthly-summary", h.putSwitch(monthlySummarySwitch))
	r.Get("/api/user/prodrome-follow-up", h.getSwitch(prodromeFollowUpSwitch))
	r.Put("/api/user/prodrome-follow-up", h.putSwitch(prodromeFollowUpSwitch))
	r.Get("/api/user/weekly-recap", h.getSwitch(weeklyRecapSwitch))
	r.Put("/api/user/weekly-recap", h.putSwitch(weeklyRecapSwitch))
}

// getDose returns one of the caller's own acute doses with its outcome, if
// any. Another user's dose, or an id that is not a uuid, is a 404.
func (h handlers) getDose(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if _, err := uuid.Parse(id); err != nil {
		httpx.Error(w, http.StatusNotFound, "Dose not found")
		return
	}
	row, err := h.d.Q.DoseWithOutcome(r.Context(), uid, id)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "Dose not found")
		return
	}
	if err != nil {
		h.d.Log.Error("Failed to load dose", "userId", uid, "doseId", id, "error", err)
		httpx.Unhandled(w)
		return
	}
	var outcome any
	if row.Helped != nil {
		outcome = httpx.O("helped", *row.Helped, "backToNormalFunction", row.BackToNormalFunction,
			"timeToReliefMinutes", row.TimeToReliefMinutes, "returnedWithin24h", row.ReturnedWithin24h)
	}
	httpx.JSON(w, http.StatusOK, httpx.O("doseId", row.DoseID, "medicationLabel", meds.Label(row.CustomName, row.CanonicalName),
		"takenAt", row.TakenAt, "dose", row.Dose, "unit", row.Unit, "attackId", row.AttackID, "isAcute", row.IsAcute,
		"outcome", outcome))
}

// takenTogether is how close two doses are to treat the same pain.
const takenTogether = 2 * time.Hour

var returnSchema = zod.Object(zod.F("returned", zod.Boolean()))

// putReturn records whether the pain came back within 24 hours of a dose. It
// can be answered once those 24 hours are over, for a dose that helped.
func (h handlers) putReturn(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if _, err := uuid.Parse(id); err != nil {
		httpx.Error(w, http.StatusNotFound, "Dose not found")
		return
	}
	body, err := httpx.ReadJSON(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return
	}
	var in struct {
		Returned bool `json:"returned"`
	}
	if err := zod.ParseInto(returnSchema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Unhandled(w)
		return
	}
	row, err := h.d.Q.DoseWithOutcome(r.Context(), uid, id)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "Dose not found")
		return
	}
	if err != nil {
		h.d.Log.Error("Failed to load dose", "userId", uid, "doseId", id, "error", err)
		httpx.Unhandled(w)
		return
	}
	now := h.d.Clock()
	if now.Sub(row.TakenAt.Time) < 24*time.Hour {
		httpx.Error(w, http.StatusConflict, "This can be answered 24 hours after the dose")
		return
	}
	if row.Helped == nil || *row.Helped != "yes" {
		httpx.Error(w, http.StatusConflict, "Only a dose that helped can be answered")
		return
	}
	err = h.d.Q.SetDoseReturned(r.Context(), q.SetDoseReturnedParams{Returned: in.Returned, Now: jsontime.New(now), UserID: uid,
		FromTs: jsontime.New(row.TakenAt.Add(-takenTogether)), ToTs: jsontime.New(row.TakenAt.Add(takenTogether))})
	if err != nil {
		h.d.Log.Error("Failed to save dose return", "userId", uid, "doseId", id, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("doseId", id, "returned", in.Returned))
}

// settingSwitch is an on/off user setting stored in user_outcome_settings,
// on by default before the row exists.
type settingSwitch struct {
	name string
	read func(q.UserOutcomeSetting) bool
	set  func(ctx context.Context, qs *q.Queries, uid string, enabled bool) error
}

var (
	doseCheckInSwitch = settingSwitch{name: "dose check-in",
		read: func(s q.UserOutcomeSetting) bool { return s.AcuteOutcomeReminderEnabled },
		set: func(ctx context.Context, qs *q.Queries, uid string, on bool) error {
			return qs.SetAcuteOutcomeReminder(ctx, uid, on)
		}}
	mohAlertSwitch = settingSwitch{name: "medication-overuse alert",
		read: func(s q.UserOutcomeSetting) bool { return s.MohAlertEnabled },
		set: func(ctx context.Context, qs *q.Queries, uid string, on bool) error {
			return qs.SetMohAlertEnabled(ctx, uid, on)
		}}
	monthlySummarySwitch = settingSwitch{name: "monthly summary",
		read: func(s q.UserOutcomeSetting) bool { return s.MonthlySummaryEnabled },
		set: func(ctx context.Context, qs *q.Queries, uid string, on bool) error {
			return qs.SetMonthlySummaryEnabled(ctx, uid, on)
		}}
	prodromeFollowUpSwitch = settingSwitch{name: "warning sign follow-up",
		read: func(s q.UserOutcomeSetting) bool { return s.ProdromeFollowUpEnabled },
		set: func(ctx context.Context, qs *q.Queries, uid string, on bool) error {
			return qs.SetProdromeFollowUpEnabled(ctx, uid, on)
		}}
	weeklyRecapSwitch = settingSwitch{name: "weekly recap",
		read: func(s q.UserOutcomeSetting) bool { return s.WeeklyRecapEnabled },
		set: func(ctx context.Context, qs *q.Queries, uid string, on bool) error {
			return qs.SetWeeklyRecapEnabled(ctx, uid, on)
		}}
)

func (h handlers) getSwitch(sw settingSwitch) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		uid := auth.UserID(r.Context())
		if uid == "" {
			httpx.Unauthorized(w)
			return
		}
		row, err := h.d.Q.GetOutcomeSettings(r.Context(), uid)
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.JSON(w, http.StatusOK, httpx.O("enabled", true))
			return
		}
		if err != nil {
			h.d.Log.Error("Failed to load "+sw.name+" setting", "userId", uid, "error", err)
			httpx.Unhandled(w)
			return
		}
		httpx.JSON(w, http.StatusOK, httpx.O("enabled", sw.read(row)))
	}
}

var switchSchema = zod.Object(zod.F("enabled", zod.Boolean()))

func (h handlers) putSwitch(sw settingSwitch) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		uid := auth.UserID(r.Context())
		if uid == "" {
			httpx.Unauthorized(w)
			return
		}
		body, err := httpx.ReadJSON(r)
		if err != nil {
			httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
			return
		}
		var in struct {
			Enabled bool `json:"enabled"`
		}
		if err := zod.ParseInto(switchSchema, body, &in); err != nil {
			var zerr *zod.Error
			if errors.As(err, &zerr) {
				httpx.ValidationError(w, zerr)
				return
			}
			httpx.Unhandled(w)
			return
		}
		if err := sw.set(r.Context(), h.d.Q, uid, in.Enabled); err != nil {
			h.d.Log.Error("Failed to update "+sw.name+" setting", "userId", uid, "error", err)
			httpx.Unhandled(w)
			return
		}
		httpx.JSON(w, http.StatusOK, httpx.O("enabled", in.Enabled))
	}
}
