// Package actionplan serves /api/action-plan.
package actionplan

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/actionplan"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/zod"
)

type handlers struct {
	d   *app.Deps
	svc *actionplan.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &actionplan.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/action-plan", h.get)
	r.Put("/api/action-plan", h.put)
	r.Delete("/api/action-plan", h.delete)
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

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	plan, err := h.svc.Get(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("action plan read failed", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	httpx.JSON(w, http.StatusOK, plan.JSON())
}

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
	var in actionplan.Plan
	if err := zod.ParseInto(actionplan.Schema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Internal(w)
		return
	}
	plan, err := h.svc.Put(r.Context(), uid, in)
	if err != nil {
		h.d.Log.Error("action plan save failed", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	httpx.JSON(w, http.StatusOK, plan.JSON())
}

func (h handlers) delete(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	if err := h.svc.Delete(r.Context(), uid); err != nil {
		httpx.Internal(w)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
