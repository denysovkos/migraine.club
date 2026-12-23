// Package accesslog serves /api/user/access-log and /api/admin/audit-log.
package accesslog

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/accesslog"
	"github.com/denysovkos/migraine.club/internal/service/community"
)

type handlers struct {
	d     *app.Deps
	svc   accesslog.Service
	roles *community.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: accesslog.Service{Q: d.Q, Log: d.Log, Now: d.Clock},
		roles: &community.Service{Q: d.Q, Log: d.Log, Now: d.Clock}}
	r.Get("/api/user/access-log", h.own)
	r.Get("/api/admin/audit-log", h.staff)
}

func (h handlers) own(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	rows, err := h.svc.ForUser(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("Error reading the access log", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, httpx.O("entries", rows))
}

func (h handlers) staff(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	admin, err := h.roles.IsAdmin(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("audit log: role lookup failed", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	if !admin {
		httpx.Error(w, http.StatusForbidden, "Forbidden")
		return
	}
	rows, err := h.d.Q.StaffActions(r.Context())
	if err != nil {
		h.d.Log.Error("Error reading the staff log", "error", err)
		httpx.Internal(w)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httpx.JSON(w, http.StatusOK, httpx.O("actions", rows))
}
