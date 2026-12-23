// Package adminstats serves /api/admin/activation.
package adminstats

import (
	"net/http"
	"slices"
	"strconv"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/activation"
	"github.com/denysovkos/migraine.club/internal/service/community"
)

// periods are the sign-up periods the page offers, in days.
var periods = []int{30, 90, 180}

type handlers struct {
	d     *app.Deps
	roles *community.Service
}

// Mount registers the route.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, roles: &community.Service{Q: d.Q, Log: d.Log, Now: d.Clock}}
	r.Get("/api/admin/activation", h.activation)
}

func (h handlers) activation(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	admin, err := h.roles.IsAdmin(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("activation report: role lookup failed", "userId", uid, "error", err)
		httpx.Internal(w)
		return
	}
	if !admin {
		httpx.Error(w, http.StatusForbidden, "Forbidden")
		return
	}

	days := 90
	if v, ok := r.URL.Query()["days"]; ok {
		days, err = strconv.Atoi(v[0])
		if err != nil || !slices.Contains(periods, days) {
			httpx.Error(w, http.StatusBadRequest, "days must be 30, 90 or 180")
			return
		}
	}

	svc := activation.Service{Q: h.d.Q, Now: h.d.Clock}
	if h.d.Cfg != nil {
		svc.Excluded = h.d.Cfg.StatsExcludedUserIDs
	}
	res, err := svc.Report(r.Context(), days)
	if err != nil {
		h.d.Log.Error("activation report failed", "error", err)
		httpx.Internal(w)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}
