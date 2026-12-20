// Package quests serves /api/quests: the optional monthly quests, and the
// switch that hides them.
package quests

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/quests"
	"github.com/denysovkos/migraine.club/internal/zod"
)

type handlers struct {
	d   *app.Deps
	svc *quests.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &quests.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/quests", h.get)
	r.Put("/api/user/monthly-quests", h.put)
}

func (h handlers) gate(w http.ResponseWriter, r *http.Request) (string, bool) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return "", false
	}
	ok, err := consent.HasHealthDataConsent(r.Context(), h.d.Q, uid)
	if err != nil {
		httpx.Unhandled(w)
		return "", false
	}
	if !ok {
		httpx.JSON(w, http.StatusForbidden, httpx.O("error", "Health data consent required", "code", "CONSENT_REQUIRED"))
		return "", false
	}
	return uid, true
}

// get is GET /api/quests: this month's quests in the user's timezone.
func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	month, err := h.svc.Get(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("Failed to build monthly quests", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, month)
}

var switchSchema = zod.Object(zod.F("enabled", zod.Boolean()))

// put is PUT /api/user/monthly-quests {enabled}: show or hide the quests.
func (h handlers) put(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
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
		httpx.Error(w, http.StatusBadRequest, "Invalid body")
		return
	}
	if err := h.d.Q.SetMonthlyQuestsEnabled(r.Context(), uid, in.Enabled); err != nil {
		h.d.Log.Error("Failed to save monthly quests setting", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("enabled", in.Enabled))
}
