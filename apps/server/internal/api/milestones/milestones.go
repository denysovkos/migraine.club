// Package milestones serves /api/milestones: how far the diary is from the
// next thing it becomes useful for.
package milestones

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/milestones"
)

type handlers struct {
	d   *app.Deps
	svc *milestones.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &milestones.Service{Q: d.Q, Now: d.Clock, InsightsEnabled: d.Cfg.EnableInsights}}
	r.Get("/api/milestones", h.get)
}

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	res, err := h.svc.Get(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("Failed to compute milestones", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}
