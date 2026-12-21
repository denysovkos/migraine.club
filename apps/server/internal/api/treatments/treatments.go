// Package treatments serves the preventive treatment dossier
// (/api/reports/treatments) and the preventives tried before the app that it
// lists (/api/prior-preventives).
package treatments

import (
	"errors"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/treatments"
	"github.com/denysovkos/migraine.club/internal/zod"
)

const month = `^(19|20)\d{2}-(0[1-9]|1[0-2])$`

var schema = zod.Object(
	zod.F("substance", zod.Enum(treatments.Substances...)),
	zod.F("customName", zod.Nullish(zod.String().Trim().Max(200))),
	zod.F("doseText", zod.Nullish(zod.String().Trim().Max(120))),
	zod.F("startMonth", zod.Nullish(zod.String().Regex(month))),
	zod.F("endMonth", zod.Nullish(zod.String().Regex(month))),
	zod.F("outcome", zod.Enum("not_effective", "not_tolerated", "not_suitable", "helped", "other")),
	zod.F("note", zod.Nullish(zod.String().Trim().Max(500))),
)

type input struct {
	Substance  string  `json:"substance"`
	CustomName *string `json:"customName"`
	DoseText   *string `json:"doseText"`
	StartMonth *string `json:"startMonth"`
	EndMonth   *string `json:"endMonth"`
	Outcome    string  `json:"outcome"`
	Note       *string `json:"note"`
}

// clean drops what does not apply and reports what does not add up.
func (in *input) clean(now time.Time) string {
	for _, p := range []**string{&in.CustomName, &in.DoseText, &in.Note} {
		if *p != nil && **p == "" {
			*p = nil
		}
	}
	if in.Substance != treatments.Other {
		in.CustomName = nil
	} else if in.CustomName == nil {
		return "customName is required"
	}
	if in.Outcome == "not_suitable" {
		// Never taken, so there is no dose and no period.
		in.DoseText, in.StartMonth, in.EndMonth = nil, nil, nil
		return ""
	}
	// The latest month that has begun anywhere.
	latest := now.UTC().Add(14 * time.Hour).Format("2006-01")
	for _, m := range []*string{in.StartMonth, in.EndMonth} {
		if m != nil && *m > latest {
			return "The period must not be in the future"
		}
	}
	if in.StartMonth != nil && in.EndMonth != nil && *in.EndMonth < *in.StartMonth {
		return "endMonth must not be before startMonth"
	}
	return ""
}

type handlers struct {
	d   *app.Deps
	svc *treatments.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &treatments.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/reports/treatments", h.dossier)
	r.Post("/api/prior-preventives", h.create)
	r.Put("/api/prior-preventives/{id}", h.update)
	r.Delete("/api/prior-preventives/{id}", h.remove)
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

// failed logs and answers 500.
func (h handlers) failed(w http.ResponseWriter, uid, what string, err error) {
	h.d.Log.Error(what, "userId", uid, "error", err)
	httpx.Unhandled(w)
}

func (h handlers) dossier(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	res, err := h.svc.Build(r.Context(), uid)
	if err != nil {
		h.failed(w, uid, "Failed to build treatment dossier", err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, res)
}

func (h handlers) read(w http.ResponseWriter, r *http.Request) (input, bool) {
	var in input
	body, err := httpx.ReadJSON(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return in, false
	}
	if err := zod.ParseInto(schema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
		} else {
			httpx.Unhandled(w)
		}
		return in, false
	}
	if msg := in.clean(h.d.Clock()); msg != "" {
		httpx.Error(w, http.StatusBadRequest, msg)
		return in, false
	}
	return in, true
}

func (h handlers) create(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	in, ok := h.read(w, r)
	if !ok {
		return
	}
	row, err := h.d.Q.CreatePriorPreventive(r.Context(), q.CreatePriorPreventiveParams{UserID: uid, Substance: in.Substance,
		CustomName: in.CustomName, DoseText: in.DoseText, StartMonth: in.StartMonth, EndMonth: in.EndMonth, Outcome: in.Outcome, Note: in.Note})
	if err != nil {
		h.failed(w, uid, "Failed to save prior preventive", err)
		return
	}
	httpx.JSON(w, http.StatusCreated, httpx.O("id", row.ID))
}

// id is the path's id. One that is not a uuid is nobody's: 404.
func id(w http.ResponseWriter, r *http.Request) (string, bool) {
	v := chi.URLParam(r, "id")
	if _, err := uuid.Parse(v); err != nil {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return "", false
	}
	return v, true
}

func (h handlers) update(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	pid, ok := id(w, r)
	if !ok {
		return
	}
	in, ok := h.read(w, r)
	if !ok {
		return
	}
	row, err := h.d.Q.UpdatePriorPreventive(r.Context(), q.UpdatePriorPreventiveParams{UserID: uid, ID: pid, Substance: in.Substance,
		CustomName: in.CustomName, DoseText: in.DoseText, StartMonth: in.StartMonth, EndMonth: in.EndMonth, Outcome: in.Outcome, Note: in.Note})
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err != nil {
		h.failed(w, uid, "Failed to update prior preventive", err)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("id", row.ID))
}

func (h handlers) remove(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	pid, ok := id(w, r)
	if !ok {
		return
	}
	n, err := h.d.Q.DeletePriorPreventive(r.Context(), uid, pid)
	if err != nil {
		h.failed(w, uid, "Failed to delete prior preventive", err)
		return
	}
	if n == 0 {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
