// Package imports serves importing attack histories from other trackers.
package imports

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/importer"
	"github.com/denysovkos/migraine.club/internal/zod"
)

type handlers struct {
	d   *app.Deps
	svc *importer.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &importer.Service{DB: d.Pool, Q: d.Q, Log: d.Log, Now: d.Clock}}
	r.Post("/api/import/migraine-buddy", h.migraineBuddy)
}

var bodySchema = zod.Object(
	zod.F("csv", zod.String().Min(1)),
	zod.F("dryRun", zod.Default(zod.Boolean(), false)),
)

// migraineBuddy imports a Migraine Buddy CSV export ({csv, dryRun}). With
// dryRun it reports what an import would do and writes nothing.
func (h handlers) migraineBuddy(w http.ResponseWriter, r *http.Request) {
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
	body, err := httpx.ReadJSON(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return
	}
	var in struct {
		CSV    string `json:"csv"`
		DryRun bool   `json:"dryRun"`
	}
	if err := zod.ParseInto(bodySchema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Unhandled(w)
		return
	}
	attacks, skipped, err := importer.ParseMigraineBuddy(in.CSV)
	if errors.Is(err, importer.ErrNotMigraineBuddy) {
		httpx.JSON(w, http.StatusBadRequest, httpx.O("error", "This is not a Migraine Buddy CSV export", "code", "NOT_MIGRAINE_BUDDY"))
		return
	}
	if len(attacks) > importer.MaxAttacks {
		httpx.JSON(w, http.StatusBadRequest, httpx.O("error", "Too many attacks in one file", "code", "TOO_MANY_ATTACKS",
			"max", importer.MaxAttacks))
		return
	}
	sum, err := h.svc.Import(r.Context(), uid, attacks, skipped, in.DryRun)
	if err != nil {
		h.d.Log.Error("Migraine Buddy import failed", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, sum)
}
