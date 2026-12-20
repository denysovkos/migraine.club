package meds

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// defaultDiaryReminderTime is the time offered before the user picks one.
const defaultDiaryReminderTime = "20:00"

// mountDiaryReminder registers the gentle daily diary reminder's setting:
// off until the user turns it on, at a time of day they choose.
func mountDiaryReminder(r chi.Router, h handlers) {
	r.Get("/api/user/diary-reminder", h.getDiaryReminder)
	r.Put("/api/user/diary-reminder", h.putDiaryReminder)
}

func (h handlers) getDiaryReminder(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	row, err := h.d.Q.GetOutcomeSettings(r.Context(), uid)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.JSON(w, http.StatusOK, httpx.O("enabled", false, "time", defaultDiaryReminderTime))
		return
	}
	if err != nil {
		h.d.Log.Error("Failed to load diary reminder setting", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("enabled", row.DiaryReminderEnabled, "time", row.DiaryReminderTime))
}

var diaryReminderSchema = zod.Object(
	zod.F("enabled", zod.Boolean()),
	zod.F("time", zod.String().Regex(`^(?:[01]\d|2[0-3]):[0-5]\d$`, "Expected HH:MM")),
)

func (h handlers) putDiaryReminder(w http.ResponseWriter, r *http.Request) {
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
		Enabled bool   `json:"enabled"`
		Time    string `json:"time"`
	}
	if err := zod.ParseInto(diaryReminderSchema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Unhandled(w)
		return
	}
	if err := h.d.Q.SetDiaryReminder(r.Context(), uid, in.Enabled, in.Time); err != nil {
		h.d.Log.Error("Failed to update diary reminder setting", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("enabled", in.Enabled, "time", in.Time))
}
