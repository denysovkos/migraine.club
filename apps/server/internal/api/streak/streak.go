// Package streak serves /api/streak: the forgiving diary-logging streak.
package streak

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/streak"
)

type handlers struct {
	d   *app.Deps
	svc *streak.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &streak.Service{Q: d.Q, Now: d.Clock}}
	r.Get("/api/streak", h.get)
}

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	res, err := h.svc.Get(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("Failed to compute the logging streak", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}
