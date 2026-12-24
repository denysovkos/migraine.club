// Package roles serves /api/moderation/role and /api/moderation/users: who
// the signed-in user is, and the roles an admin gives to others.
package roles

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/accesslog"
	svc "github.com/denysovkos/migraine.club/internal/service/roles"
	"github.com/denysovkos/migraine.club/internal/zod"
)

var roleSchema = zod.Object(
	zod.F("userId", zod.String()),
	zod.F("role", zod.Enum("user", "moderator", "admin")),
)

type handlers struct {
	d     *app.Deps
	svc   *svc.Service
	audit accesslog.Service
}

// Mount registers the routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: &svc.Service{Q: d.Q, Log: d.Log, Now: d.Clock},
		audit: accesslog.Service{Q: d.Q, Log: d.Log, Now: d.Clock}}
	r.Get("/api/moderation/role", h.role)
	r.Get("/api/moderation/users", h.admin(h.users))
	r.Post("/api/moderation/users", h.admin(h.setRole))
}

func (h handlers) internal(w http.ResponseWriter, msg string, err error) {
	h.d.Log.Error(msg, "error", err)
	httpx.Error(w, http.StatusInternalServerError, "Internal server error")
}

func validation(w http.ResponseWriter, err error) bool {
	var zerr *zod.Error
	if errors.As(err, &zerr) {
		httpx.JSON(w, http.StatusBadRequest, httpx.O("error", "Validation error", "details", zerr.Flatten()))
		return true
	}
	return false
}

// parse reads the body and validates it; it answers the request itself
// unless ok. A malformed body was a 500: request.json() threw.
func (h handlers) parse(w http.ResponseWriter, r *http.Request, s zod.Schema, msg string) (map[string]any, bool) {
	body, err := httpx.ReadJSON(r)
	if err != nil {
		h.internal(w, msg, err)
		return nil, false
	}
	v, err := zod.Parse(s, body)
	if err != nil {
		if !validation(w, err) {
			h.internal(w, msg, err)
		}
		return nil, false
	}
	return v.(map[string]any), true
}

// admin wraps a handler that needs the admin role.
func (h handlers) admin(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		uid := auth.UserID(r.Context())
		if uid == "" {
			httpx.Unauthorized(w)
			return
		}
		ok, err := h.svc.IsAdmin(r.Context(), uid)
		if err != nil {
			h.internal(w, "Error checking the admin role", err)
			return
		}
		if !ok {
			httpx.Error(w, http.StatusForbidden, "Forbidden")
			return
		}
		next(w, r, uid)
	}
}

func (h handlers) role(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	role, err := h.svc.UserRole(r.Context(), uid)
	if err != nil {
		h.internal(w, "Error fetching user role", err)
		return
	}
	shown := role
	if shown == "" {
		shown = "user"
	}
	httpx.JSON(w, http.StatusOK, httpx.O("role", shown, "isAdmin", role == "admin"))
}

func (h handlers) users(w http.ResponseWriter, r *http.Request, uid string) {
	search := ""
	if v, ok := r.URL.Query()["search"]; ok {
		search = v[0]
	}
	users, err := h.svc.Users(r.Context(), search, 50)
	if err != nil {
		h.internal(w, "Error fetching users", err)
		return
	}
	if err := h.audit.Staff(r.Context(), accesslog.Action{ActorID: uid, Name: "users_viewed"}); err != nil {
		h.internal(w, "Error recording the user list view", err)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("users", users))
}

func (h handlers) setRole(w http.ResponseWriter, r *http.Request, uid string) {
	m, ok := h.parse(w, r, roleSchema, "Error updating user role")
	if !ok {
		return
	}
	target, role := m["userId"].(string), m["role"].(string)
	if target == uid && role != "admin" {
		httpx.Error(w, http.StatusBadRequest, "Cannot remove your own admin role")
		return
	}
	done, err := h.svc.SetRole(r.Context(), uid, target, role)
	if err != nil {
		h.internal(w, "Error updating user role", err)
		return
	}
	if !done {
		httpx.Error(w, http.StatusNotFound, "User not found")
		return
	}
	h.audit.StaffDone(r.Context(), accesslog.Action{ActorID: uid, Name: "role_changed", TargetType: "user", TargetID: target, Detail: role})
	httpx.JSON(w, http.StatusOK, httpx.O("success", true))
}
