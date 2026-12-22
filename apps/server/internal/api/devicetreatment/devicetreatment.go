// Package devicetreatment serves /api/device-treatments: neuromodulation
// devices and nerve blocks, and whether they helped.
package devicetreatment

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/api/idem"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/devicetreatment"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// A session may be entered this many days later.
const maxAgeDays = 30

var (
	logSchema = zod.Object(
		zod.F("kind", zod.Enum(devicetreatment.Kinds...)),
		zod.F("customName", zod.Optional(zod.String().Trim().Max(80))),
		zod.F("purpose", zod.Default(zod.Enum(devicetreatment.Purposes...), devicetreatment.Acute)),
		zod.F("durationMinutes", zod.Optional(zod.Number().Int().Min(1).Max(240))),
		zod.F("usedAt", zod.Optional(zod.String())),
		zod.F("attackId", zod.Optional(zod.Number().Int().Min(1))),
	)
	answerSchema = zod.Object(zod.F("helped", zod.Enum(devicetreatment.Answers...)))
)

type handlers struct {
	d   *app.Deps
	svc *devicetreatment.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &devicetreatment.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/device-treatments", h.overview)
	r.Post("/api/device-treatments", h.log)
	r.Get("/api/device-treatments/{id}", h.get)
	r.Put("/api/device-treatments/{id}", h.answer)
	r.Delete("/api/device-treatments/{id}", h.remove)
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

// one is gate plus the path's id. An id that is not a uuid is nobody's: 404.
func (h handlers) one(w http.ResponseWriter, r *http.Request) (uid, id string, ok bool) {
	if uid, ok = h.gate(w, r); !ok {
		return "", "", false
	}
	id = chi.URLParam(r, "id")
	if _, err := uuid.Parse(id); err != nil {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return "", "", false
	}
	return uid, id, true
}

func (h handlers) failed(w http.ResponseWriter, uid, what string, err error) {
	h.d.Log.Error(what, "userId", uid, "error", err)
	httpx.Unhandled(w)
}

// read parses the body into dst; false when it already answered.
func read(w http.ResponseWriter, r *http.Request, schema zod.Schema, dst any) bool {
	body, err := httpx.ReadJSON(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return false
	}
	if err := zod.ParseInto(schema, body, dst); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
		} else {
			httpx.Unhandled(w)
		}
		return false
	}
	return true
}

func (h handlers) overview(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	res, err := h.svc.Overview(r.Context(), uid)
	if err != nil {
		h.failed(w, uid, "Failed to load device treatments", err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

func (h handlers) log(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	idem.Wrap(h.d.Q, h.d.Log, h.d.Clock, w, r, uid, "device-treatments", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Kind            string `json:"kind"`
			CustomName      string `json:"customName"`
			Purpose         string `json:"purpose"`
			DurationMinutes *int32 `json:"durationMinutes"`
			UsedAt          string `json:"usedAt"`
			AttackID        *int32 `json:"attackId"`
		}
		if !read(w, r, logSchema, &in) {
			return
		}
		var custom *string
		if in.Kind == devicetreatment.Other {
			name := jsx.Trim(in.CustomName)
			if name == "" {
				httpx.Error(w, http.StatusBadRequest, "customName is required for another treatment")
				return
			}
			custom = &name
		}
		at, msg := idem.ResolveCapturedAt(in.UsedAt, h.d.Clock(), maxAgeDays, 0)
		if msg != "" {
			httpx.Error(w, http.StatusBadRequest, msg)
			return
		}
		id, err := h.svc.Log(r.Context(), uid, devicetreatment.Input{Kind: in.Kind, CustomName: custom, Purpose: in.Purpose,
			DurationMinutes: in.DurationMinutes, UsedAt: at, AttackID: in.AttackID})
		if err != nil {
			h.failed(w, uid, "Failed to save device treatment", err)
			return
		}
		httpx.JSON(w, http.StatusCreated, httpx.O("id", id))
	})
}

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	uid, id, ok := h.one(w, r)
	if !ok {
		return
	}
	row, err := h.d.Q.GetDeviceTreatment(r.Context(), uid, id)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err != nil {
		h.failed(w, uid, "Failed to load device treatment", err)
		return
	}
	httpx.JSON(w, http.StatusOK, devicetreatment.FromRow(row))
}

func (h handlers) answer(w http.ResponseWriter, r *http.Request) {
	uid, id, ok := h.one(w, r)
	if !ok {
		return
	}
	var in struct {
		Helped string `json:"helped"`
	}
	if !read(w, r, answerSchema, &in) {
		return
	}
	n, err := h.d.Q.AnswerDeviceTreatment(r.Context(), in.Helped, uid, id)
	if err != nil {
		h.failed(w, uid, "Failed to answer device treatment", err)
		return
	}
	if n == 0 {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("id", id, "helped", in.Helped))
}

func (h handlers) remove(w http.ResponseWriter, r *http.Request) {
	uid, id, ok := h.one(w, r)
	if !ok {
		return
	}
	n, err := h.d.Q.DeleteDeviceTreatment(r.Context(), uid, id)
	if err != nil {
		h.failed(w, uid, "Failed to delete device treatment", err)
		return
	}
	if n == 0 {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
