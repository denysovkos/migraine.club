// Package recap serves /api/recap/week: Ollie's look back at one finished
// Monday-to-Sunday week.
package recap

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/weekrecap"
)

type handlers struct {
	d   *app.Deps
	svc *weekrecap.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &weekrecap.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/recap/week", h.week)
}

// week is GET /api/recap/week?week=YYYY-MM-DD (a Monday; default the last
// finished week in the user's timezone).
func (h handlers) week(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	ok, err := consent.HasHealthDataConsent(r.Context(), h.d.Q, uid)
	if err != nil {
		httpx.Unhandled(w)
		return
	}
	if !ok {
		httpx.JSON(w, http.StatusForbidden, httpx.O("error", "Health data consent required", "code", "CONSENT_REQUIRED"))
		return
	}
	week := r.URL.Query().Get("week")
	if !r.URL.Query().Has("week") {
		_, loc, err := h.svc.Zone(r.Context(), uid)
		if err != nil {
			httpx.Unhandled(w)
			return
		}
		week = weekrecap.PreviousWeek(h.d.Clock(), loc)
	}
	rec, err := h.svc.Build(r.Context(), uid, week)
	if errors.Is(err, weekrecap.ErrBadWeek) {
		httpx.JSON(w, http.StatusBadRequest, httpx.O("error", "week must be the Monday (YYYY-MM-DD) of a finished week"))
		return
	}
	if err != nil {
		h.d.Log.Error("Failed to build weekly recap", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, rec)
}
