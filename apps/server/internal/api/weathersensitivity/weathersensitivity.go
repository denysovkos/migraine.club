// Package weathersensitivity serves GET /api/weather-sensitivity.
package weathersensitivity

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/weathersensitivity"
)

type handlers struct {
	d   *app.Deps
	svc *weathersensitivity.Service
}

// Mount registers the route.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &weathersensitivity.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/weather-sensitivity", h.get)
}

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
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
	res, err := h.svc.ForUser(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("weather sensitivity failed", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	httpx.JSON(w, http.StatusOK, res.JSON())
}
