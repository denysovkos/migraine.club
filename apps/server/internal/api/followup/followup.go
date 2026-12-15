// Package followup serves /api/appointment-preps/{id}/follow-up and
// /api/appointment-follow-ups/latest.
package followup

import (
	"errors"
	"net/http"
	"regexp"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/followup"
	"github.com/denysovkos/migraine.club/internal/zod"
)

var uuidRe = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

type handlers struct {
	d   *app.Deps
	svc *followup.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &followup.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/appointment-preps/{id}/follow-up", h.get)
	r.Put("/api/appointment-preps/{id}/follow-up", h.put)
	r.Delete("/api/appointment-preps/{id}/follow-up", h.delete)
	r.Get("/api/appointment-follow-ups/latest", h.latest)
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

// prep gates the request and returns the prep id from the path.
func (h handlers) prep(w http.ResponseWriter, r *http.Request) (string, string, bool) {
	uid, ok := h.gate(w, r)
	if !ok {
		return "", "", false
	}
	id := chi.URLParam(r, "id")
	if !uuidRe.MatchString(id) {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return "", "", false
	}
	return uid, id, true
}

func (h handlers) fail(w http.ResponseWriter, err error) {
	if errors.Is(err, followup.ErrNotFound) {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	h.d.Log.Error("appointment follow-up failed", "error", err)
	httpx.Internal(w)
}

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	uid, id, ok := h.prep(w, r)
	if !ok {
		return
	}
	res, err := h.svc.ForPrep(r.Context(), uid, id)
	if err != nil {
		h.fail(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

func (h handlers) put(w http.ResponseWriter, r *http.Request) {
	uid, id, ok := h.prep(w, r)
	if !ok {
		return
	}
	body, err := httpx.ReadJSON(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return
	}
	var in followup.Input
	if err := zod.ParseInto(followup.Schema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Internal(w)
		return
	}
	res, err := h.svc.Put(r.Context(), uid, id, in)
	if err != nil {
		h.fail(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

func (h handlers) delete(w http.ResponseWriter, r *http.Request) {
	uid, id, ok := h.prep(w, r)
	if !ok {
		return
	}
	if err := h.svc.Delete(r.Context(), uid, id); err != nil {
		h.fail(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h handlers) latest(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	res, err := h.svc.Latest(r.Context(), uid)
	if err != nil {
		h.fail(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}
