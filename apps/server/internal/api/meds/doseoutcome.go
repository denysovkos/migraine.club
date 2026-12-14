package meds

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/meds"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// mountDoseCheckIn registers the routes behind the "did it help?" push: the
// dose the check-in page asks about, and the user's on/off switch for it.
func mountDoseCheckIn(r chi.Router, h handlers) {
	r.Get("/api/acute-doses/{id}", h.getDose)
	r.Get("/api/user/dose-checkin", h.getDoseCheckIn)
	r.Put("/api/user/dose-checkin", h.putDoseCheckIn)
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
			"timeToReliefMinutes", row.TimeToReliefMinutes)
	}
	httpx.JSON(w, http.StatusOK, httpx.O("doseId", row.DoseID, "medicationLabel", meds.Label(row.CustomName, row.CanonicalName),
		"takenAt", row.TakenAt, "dose", row.Dose, "unit", row.Unit, "attackId", row.AttackID, "isAcute", row.IsAcute,
		"outcome", outcome))
}

// doseCheckInEnabled reads the switch. No settings row means it is on.
func (h handlers) doseCheckInEnabled(r *http.Request, uid string) (bool, error) {
	row, err := h.d.Q.GetOutcomeSettings(r.Context(), uid)
	if errors.Is(err, pgx.ErrNoRows) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	return row.AcuteOutcomeReminderEnabled, nil
}

func (h handlers) getDoseCheckIn(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	enabled, err := h.doseCheckInEnabled(r, uid)
	if err != nil {
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("enabled", enabled))
}

var doseCheckInSchema = zod.Object(zod.F("enabled", zod.Boolean()))

func (h handlers) putDoseCheckIn(w http.ResponseWriter, r *http.Request) {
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
	if err := zod.ParseInto(doseCheckInSchema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Unhandled(w)
		return
	}
	if err := h.d.Q.SetAcuteOutcomeReminder(r.Context(), uid, in.Enabled); err != nil {
		h.d.Log.Error("Failed to update dose check-in setting", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("enabled", in.Enabled))
}
