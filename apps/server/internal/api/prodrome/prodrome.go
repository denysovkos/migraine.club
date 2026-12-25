// Package prodrome serves /api/prodromes: "I feel one coming", its follow-up
// and how reliable the user's warning signs are.
package prodrome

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
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/episodes"
	"github.com/denysovkos/migraine.club/internal/service/prodrome"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// An entry synced from an offline device may be this old.
const maxAgeDays = 7

var (
	logSchema = zod.Object(
		zod.F("symptoms", zod.Default(zod.Array(zod.Enum(episodes.ProdromeSymptoms...)).Max(len(episodes.ProdromeSymptoms)), []any{})),
		zod.F("feltAt", zod.Optional(zod.String())),
	)
	answerSchema = zod.Object(zod.F("painCame", zod.Boolean()))
)

type handlers struct {
	d   *app.Deps
	svc *prodrome.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &prodrome.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/prodromes", h.overview)
	r.Post("/api/prodromes", h.log)
	r.Put("/api/prodromes/{id}", h.answer)
	r.Delete("/api/prodromes/{id}", h.remove)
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
		h.failed(w, uid, "Failed to load warning signs", err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

func (h handlers) log(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	idem.Wrap(h.d.Q, h.d.Log, h.d.Clock, w, r, uid, "prodromes", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Symptoms []string `json:"symptoms"`
			FeltAt   string   `json:"feltAt"`
		}
		if !read(w, r, logSchema, &in) {
			return
		}
		at, msg := idem.ResolveCapturedAt(in.FeltAt, h.d.Clock(), maxAgeDays, 0)
		if msg != "" {
			httpx.Error(w, http.StatusBadRequest, msg)
			return
		}
		id, err := h.svc.Log(r.Context(), uid, at, in.Symptoms)
		if err != nil {
			h.failed(w, uid, "Failed to save warning signs", err)
			return
		}
		httpx.JSON(w, http.StatusCreated, httpx.O("id", id))
	})
}

// pathID is the path's id. One that is not a uuid is nobody's: 404.
func pathID(w http.ResponseWriter, r *http.Request) (string, bool) {
	v := chi.URLParam(r, "id")
	if _, err := uuid.Parse(v); err != nil {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return "", false
	}
	return v, true
}

func (h handlers) answer(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in struct {
		PainCame bool `json:"painCame"`
	}
	if !read(w, r, answerSchema, &in) {
		return
	}
	row, err := h.d.Q.GetProdrome(r.Context(), uid, id)
	if errors.Is(err, pgx.ErrNoRows) {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	if err != nil {
		h.failed(w, uid, "Failed to load warning signs", err)
		return
	}
	if !in.PainCame && h.d.Clock().Sub(row.FeltAt.Time) < prodrome.AskAfter {
		httpx.Error(w, http.StatusConflict, "It is too early to say that no pain followed")
		return
	}
	if err := h.d.Q.AnswerProdrome(r.Context(), in.PainCame, uid, id); err != nil {
		h.failed(w, uid, "Failed to answer warning signs", err)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("id", id, "painCame", in.PainCame))
}

func (h handlers) remove(w http.ResponseWriter, r *http.Request) {
	uid, ok := h.gate(w, r)
	if !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	n, err := h.d.Q.DeleteProdrome(r.Context(), uid, id)
	if err != nil {
		h.failed(w, uid, "Failed to delete warning signs", err)
		return
	}
	if n == 0 {
		httpx.Error(w, http.StatusNotFound, "Not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
