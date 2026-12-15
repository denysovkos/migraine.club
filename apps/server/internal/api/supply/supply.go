// Package supply serves /api/medication-supply and
// /api/user-medications/{id}/supply.
package supply

import (
	"errors"
	"net/http"
	"regexp"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/supply"
	"github.com/denysovkos/migraine.club/internal/zod"
)

var uuidRe = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

type handlers struct {
	d   *app.Deps
	svc *supply.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &supply.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/medication-supply", h.list)
	r.Put("/api/user-medications/{id}/supply", h.put)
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

func (h handlers) list(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	res, err := h.svc.List(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("medication supply read failed", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

func (h handlers) put(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !uuidRe.MatchString(id) {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	body, err := httpx.ReadJSON(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return
	}
	parsed, err := zod.Parse(supply.Schema, body)
	if err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Internal(w)
		return
	}
	res, err := h.svc.Update(r.Context(), uid, id, parsed.(map[string]any))
	if errors.Is(err, supply.ErrNotFound) {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err != nil {
		h.d.Log.Error("medication supply save failed", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}
