package share

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/jsx"
	"github.com/denysovkos/migraine.club/internal/service/accesslog"
	"github.com/denysovkos/migraine.club/internal/service/consent"
)

var uuidRe = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// Clinician portal statuses of a claimed link, as the doctor's list shows them.
const (
	statusActive  = "active"
	statusExpired = "expired"
	statusRevoked = "revoked"
	// The patient withdrew health-data consent: nothing is shared for now.
	statusPaused = "paused"
)

// verifiedClinician is the signed-in user, if an admin verified them as a
// doctor. It writes the 401 or 403 itself and returns "" otherwise.
func (h handlers) verifiedClinician(w http.ResponseWriter, r *http.Request) string {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return ""
	}
	ok, err := h.d.Q.IsVerifiedDoctor(r.Context(), uid)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		h.d.Log.Error("Error checking clinician", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "Failed to check clinician")
		return ""
	}
	if !ok {
		codeError(w, http.StatusForbidden, "Only verified doctors can use the clinician portal", "NOT_VERIFIED_CLINICIAN")
		return ""
	}
	return uid
}

// clinicianMe tells the app whether to offer the clinician portal.
func (h handlers) clinicianMe(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	ok, err := h.d.Q.IsVerifiedDoctor(r.Context(), uid)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		h.d.Log.Error("Error checking clinician", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "Failed to check clinician")
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("verified", ok))
}

// claim adds a share link to the signed-in verified doctor's patient list.
// Holding the link is the patient's permission; the first doctor to claim it
// keeps it, and the patient sees who did.
func (h handlers) claim(w http.ResponseWriter, r *http.Request) {
	uid := h.verifiedClinician(w, r)
	if uid == "" {
		return
	}
	token, err := url.PathUnescape(chi.URLParam(r, "token"))
	if err != nil {
		token = chi.URLParam(r, "token")
	}
	if len(jsx.CharCodes(token)) < 20 {
		codeError(w, http.StatusBadRequest, "Invalid token", "INVALID_TOKEN")
		return
	}
	fail := func(err error) {
		var se statusError
		if errors.As(err, &se) {
			codeError(w, se.status, se.msg, se.code)
			return
		}
		h.d.Log.Error("Error claiming share link", "error", err)
		codeError(w, http.StatusInternalServerError, "Failed to add patient", "SERVER_ERROR")
	}
	link, err := h.d.Q.ShareLinkByTokenHash(r.Context(), hashToken(token))
	if errors.Is(err, pgx.ErrNoRows) {
		fail(statusError{http.StatusNotFound, "Link not found", "NOT_FOUND"})
		return
	}
	if err != nil {
		fail(err)
		return
	}
	if link.UserID == uid {
		fail(statusError{http.StatusBadRequest, "This is your own link", "OWN_LINK"})
		return
	}
	now := h.d.Clock().Truncate(time.Millisecond)
	if err := h.checkActive(r.Context(), link, now); err != nil {
		fail(err)
		return
	}
	if err := h.checkPin(r.Context(), link, token, r.Header.Get(pinHeader)); err != nil {
		fail(err)
		return
	}
	ids, err := h.d.Q.ClaimShareLink(r.Context(), &uid, jsontime.New(now), link.ID)
	if err != nil {
		fail(err)
		return
	}
	if len(ids) == 0 {
		fail(statusError{http.StatusConflict, "Another doctor already added this link", "ALREADY_CLAIMED"})
		return
	}
	if link.ClaimedByClinicianID == nil {
		if err := h.access.Record(r.Context(), accesslog.Access{UserID: link.UserID, Event: accesslog.ClinicianAdded, ActorID: uid, LinkID: link.ID}); err != nil {
			h.d.Log.Error("Added patient not recorded in the access log", "shareLinkId", link.ID, "error", err)
		}
	}
	httpx.JSON(w, http.StatusOK, httpx.O("id", link.ID))
}

func (h handlers) linkStatus(ctx context.Context, isRevoked bool, expiresAt time.Time, patient string, now time.Time) (string, error) {
	switch {
	case isRevoked:
		return statusRevoked, nil
	case now.After(expiresAt):
		return statusExpired, nil
	}
	ok, err := consent.HasHealthDataConsent(ctx, h.d.Q, patient)
	if err != nil {
		return "", err
	}
	if !ok {
		return statusPaused, nil
	}
	return statusActive, nil
}

// patients lists the links this doctor claimed, newest first, without any
// health data: that is read per patient, and counted as an access.
func (h handlers) patients(w http.ResponseWriter, r *http.Request) {
	uid := h.verifiedClinician(w, r)
	if uid == "" {
		return
	}
	fail := func(err error) {
		h.d.Log.Error("Error listing clinician patients", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "Failed to fetch patients")
	}
	rows, err := h.d.Q.ClinicianPatients(r.Context(), &uid)
	if err != nil {
		fail(err)
		return
	}
	now := h.d.Clock().Truncate(time.Millisecond)
	iso := func(t *jsontime.Time) any {
		if t == nil || t.IsZero() {
			return nil
		}
		return jsontime.Format(t.Time)
	}
	out := make([]any, 0, len(rows))
	for _, row := range rows {
		status, err := h.linkStatus(r.Context(), row.IsRevoked, row.ExpiresAt.Time, row.UserID, now)
		if err != nil {
			fail(err)
			return
		}
		display := "Patient"
		if row.PatientDisplayName != nil && *row.PatientDisplayName != "" {
			display = *row.PatientDisplayName
		}
		out = append(out, httpx.O("id", row.ID, "patientDisplayName", display, "label", row.Label,
			"recipientName", row.RecipientName, "expiresAt", jsontime.Format(row.ExpiresAt.Time),
			"dateRange", httpx.O("start", iso(row.DateRangeStart), "end", iso(row.DateRangeEnd)),
			"claimedAt", iso(row.ClaimedAt), "lastAccessedAt", iso(row.LastAccessedAt), "status", status))
	}
	httpx.JSON(w, http.StatusOK, out)
}

// patientID is the {id} of a /api/clinician/patients/{id} route, or "" after
// writing a 404: an id that is not a uuid can name no link.
func patientID(w http.ResponseWriter, r *http.Request) string {
	id := chi.URLParam(r, "id")
	if !uuidRe.MatchString(id) {
		codeError(w, http.StatusNotFound, "Patient not found", "NOT_FOUND")
		return ""
	}
	return id
}

// patient is the read-only report of one claimed link, the same data the
// public link shows.
func (h handlers) patient(w http.ResponseWriter, r *http.Request) {
	uid := h.verifiedClinician(w, r)
	if uid == "" {
		return
	}
	id := patientID(w, r)
	if id == "" {
		return
	}
	link, err := h.d.Q.ClinicianPatientLink(r.Context(), id, &uid)
	var body *httpx.Object
	if err == nil {
		body, err = h.report(r.Context(), link, accesslog.Access{UserID: link.UserID, Event: accesslog.ClinicianOpened, ActorID: uid, LinkID: link.ID})
	}
	if errors.Is(err, pgx.ErrNoRows) {
		codeError(w, http.StatusNotFound, "Patient not found", "NOT_FOUND")
		return
	}
	if err != nil {
		var se statusError
		if errors.As(err, &se) {
			codeError(w, se.status, se.msg, se.code)
			return
		}
		h.d.Log.Error("Error fetching clinician patient", "error", err)
		codeError(w, http.StatusInternalServerError, "Failed to fetch data", "SERVER_ERROR")
		return
	}
	httpx.JSON(w, http.StatusOK, body)
}

// removePatient takes a link off the doctor's list. The link itself keeps
// working for whoever holds it until the patient revokes it or it expires.
func (h handlers) removePatient(w http.ResponseWriter, r *http.Request) {
	uid := h.verifiedClinician(w, r)
	if uid == "" {
		return
	}
	id := patientID(w, r)
	if id == "" {
		return
	}
	ids, err := h.d.Q.UnclaimShareLink(r.Context(), jsontime.New(h.d.Clock()), id, &uid)
	if err != nil {
		h.d.Log.Error("Error removing clinician patient", "error", err)
		httpx.Error(w, http.StatusInternalServerError, "Failed to remove patient")
		return
	}
	if len(ids) == 0 {
		codeError(w, http.StatusNotFound, "Patient not found", "NOT_FOUND")
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("success", true))
}
