// Package imports serves importing attack histories from other trackers.
package imports

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/importer"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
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
	zod.F("mapping", zod.Optional(zod.Object(
		zod.F("fields", zod.Record(zod.Enum(importer.FieldKeys()...), zod.Number().Int().Min(0))),
		zod.F("dateOrder", zod.Enum("", "dmy", "mdy", "ymd")),
	))),
	zod.F("timeZone", zod.Optional(zod.String().Max(64))),
)

// migraineBuddy imports a Migraine Buddy CSV export ({csv, dryRun}). With
// dryRun it reports what an import would do and writes nothing.
//
// An English export needs no more. For any other the dry run also answers
// with a mapping: which column it takes for which field, for the user to check.
// The client sends the mapping back, corrected or not, to preview and import.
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
		CSV      string            `json:"csv"`
		DryRun   bool              `json:"dryRun"`
		Mapping  *importer.Mapping `json:"mapping"`
		TimeZone string            `json:"timeZone"`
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
	var attacks []importer.Attack
	var skipped []importer.RowError
	var proposal *importer.Proposal
	if in.Mapping == nil {
		attacks, skipped, err = importer.ParseMigraineBuddy(in.CSV)
	}
	if in.Mapping != nil || errors.Is(err, importer.ErrNotMigraineBuddy) {
		table, err := importer.ReadTable(in.CSV, h.d.Clock())
		if err != nil {
			httpx.JSON(w, http.StatusBadRequest, httpx.O("error", "This is not a Migraine Buddy CSV export", "code", "NOT_MIGRAINE_BUDDY"))
			return
		}
		m := importer.Mapping{}
		if in.Mapping != nil {
			m = *in.Mapping
		} else {
			m = table.Guess()
		}
		if !table.Valid(m) || !in.DryRun && (in.Mapping == nil || !m.Complete()) {
			httpx.JSON(w, http.StatusBadRequest, httpx.O("error", "The columns of this file need a mapping", "code", "MAPPING_REQUIRED"))
			return
		}
		if in.DryRun {
			p := table.Propose(m)
			proposal, m = &p, p.Mapping
		}
		if m.Complete() {
			zone, err := h.zone(r.Context(), uid, in.TimeZone)
			if err != nil {
				httpx.Unhandled(w)
				return
			}
			attacks, skipped = table.Attacks(m, zone)
		}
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
	sum.Mapping = proposal
	httpx.JSON(w, http.StatusOK, sum)
}

// zone is where the times of an export without UTC offsets were written: the
// browser's time zone, else the one in the user's settings.
func (h handlers) zone(ctx context.Context, uid, browser string) (*time.Location, error) {
	if browser != "" && browser != "Local" {
		if loc, err := time.LoadLocation(browser); err == nil {
			return loc, nil
		}
	}
	name, err := usertz.Get(ctx, h.d.Q, uid)
	if err != nil {
		return nil, err
	}
	loc, err := time.LoadLocation(name)
	if err != nil {
		return time.UTC, nil
	}
	return loc, nil
}
