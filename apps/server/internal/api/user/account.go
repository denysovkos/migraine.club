package user

import (
	"net/http"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/db"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/accesslog"
	"github.com/denysovkos/migraine.club/internal/service/accountdeletion"
	"github.com/denysovkos/migraine.club/internal/service/dataexport"
)

type accountHandlers struct{ d *app.Deps }

// export is GET /api/user/export?format=json|csv.
func (h accountHandlers) export(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	format := "json"
	if v, ok := r.URL.Query()["format"]; ok {
		format = v[0]
	}
	if format != "json" && format != "csv" {
		httpx.Error(w, http.StatusBadRequest, "Invalid format. Use json or csv.")
		return
	}
	if h.d.Cfg.FreshSignIn && !auth.RequireFresh(w, r, auth.FreshStrict) {
		return
	}
	fail := func(err error) {
		h.d.Log.Error("Error generating user data export", "userId", uid, "error", err)
		httpx.Error(w, http.StatusInternalServerError, "Failed to export data")
	}
	now := h.d.Clock()
	// Also collects community posts and uploaded documents, which only the
	// system role reads. Every query filters by owner (see dataexport.Specs).
	data, err := dataexport.Collect(db.AsSystem(r.Context()), h.d.Pool, uid, jsontime.New(now).Time)
	if err != nil {
		fail(err)
		return
	}
	access := accesslog.Service{Q: h.d.Q, Log: h.d.Log, Now: h.d.Clock}
	if err := access.Record(r.Context(), accesslog.Access{UserID: uid, Event: accesslog.Exported, ActorID: uid}); err != nil {
		fail(err)
		return
	}
	base := dataexport.FileBaseName(now)
	h.d.Log.Info("User data export generated", "userId", uid, "format", format, "rows", data.CountRows())

	w.Header().Set("Cache-Control", "no-store, private")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if format == "csv" {
		archive, err := data.CSVArchive()
		if err != nil {
			w.Header().Del("Cache-Control")
			w.Header().Del("X-Content-Type-Options")
			fail(err)
			return
		}
		w.Header().Set("Content-Type", "application/zip")
		w.Header().Set("Content-Disposition", `attachment; filename="`+base+`-csv.zip"`)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(archive)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+base+`.json"`)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data.JSON())
}

// deleteAccount is DELETE /api/user/delete-account. It erases every row the
// user owns (see accountdeletion) and their uploaded documents, then the
// Clerk user.
func (h accountHandlers) deleteAccount(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	if h.d.Cfg.FreshSignIn && !auth.RequireFresh(w, r, auth.FreshStrict) {
		return
	}
	h.d.Log.Info("Starting account deletion", "userId", uid)
	ctx := r.Context()
	storage := ""
	if h.d.Cfg != nil {
		storage = h.d.Cfg.FilesStoragePath
	}
	res, err := accountdeletion.Delete(db.AsSystem(ctx), h.d.Pool, h.d.Log, uid, h.d.Clock(), storage)
	if err != nil {
		h.d.Log.Error("Error deleting user account", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "Failed to delete account. Please try again or contact support.")
		return
	}
	h.d.Log.Info("User data deleted", "userId", uid, "episodesDeleted", res.Rows["episode"], "filesDeleted", res.Files)
	var clerkErr error
	if h.d.Cfg.E2EMockAuth {
		// Mock-auth users have no Clerk account to remove.
		h.d.Log.Info("Clerk deletion skipped under mock auth", "userId", uid)
	} else if h.d.Clerk == nil {
		h.d.Log.Error("Failed to delete Clerk user", "userId", uid, "error", "no Clerk client")
	} else if clerkErr = h.d.Clerk.DeleteUser(ctx, uid); clerkErr == nil {
		h.d.Log.Info("Clerk user deleted", "userId", uid)
	}
	if clerkErr != nil {
		// The data is gone, but the sign-in still exists. Say so instead of
		// reporting a full deletion, so the user can ask support to finish it.
		h.d.Log.Error("Failed to delete Clerk user", "userId", uid, "error", clerkErr)
		httpx.JSON(w, http.StatusBadGateway, httpx.O("success", false, "dataDeleted", true, "code", "SIGN_IN_NOT_DELETED",
			"error", "Your data has been deleted, but your sign-in could not be removed. Please try again or contact support."))
		return
	}
	h.d.Log.Info("Account deletion completed", "userId", uid)
	httpx.JSON(w, http.StatusOK, httpx.O("success", true, "message", "Account and all associated data have been deleted"))
}
