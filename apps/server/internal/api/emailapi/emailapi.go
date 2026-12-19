// Package emailapi is the email settings, the test email, the one-click
// unsubscribe and Resend's webhook.
package emailapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/service/consent"
	"github.com/denysovkos/migraine.club/internal/service/email"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
	"github.com/denysovkos/migraine.club/internal/service/profile"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// Defaults for the e2e build, which has no Resend account: emails go to the
// sink, and the link secret is one the specs know.
const (
	E2ELinkSecret = "e2e-email-link-secret"
	defaultFrom   = "Migraine Club <hello@migraine.club>"
	defaultAppURL = "https://migraine.club"
)

// NewService builds the email service from the config: Resend when there is
// an API key, the sink under E2E_MOCK_AUTH, and nothing otherwise.
func NewService(d *app.Deps) *email.Service {
	s := &email.Service{Q: d.Q, Users: d.Users, Log: d.Log, Now: d.Clock,
		From: d.Cfg.EmailFrom, Links: email.Links{Secret: d.Cfg.EmailLinkSecret, AppURL: d.Cfg.AppURL}}
	if s.Links.AppURL == "" {
		s.Links.AppURL = defaultAppURL
	}
	switch {
	case d.Cfg.ResendAPIKey != "":
		s.Sender = email.Resend{APIKey: d.Cfg.ResendAPIKey, HTTP: d.HTTP}
	case d.Cfg.E2EMockAuth:
		s.Sender = email.Sink{}
		if s.Links.Secret == "" {
			s.Links.Secret = E2ELinkSecret
		}
		if s.From == "" {
			s.From = defaultFrom
		}
	}
	return s
}

type handlers struct {
	d   *app.Deps
	svc *email.Service
}

// Mount registers the email routes.
func Mount(r chi.Router, d *app.Deps) {
	h := handlers{d: d, svc: NewService(d)}
	r.Get("/api/user/email", h.get)
	r.Put("/api/user/email", h.put)
	r.Post("/api/user/email/test", h.test)
	r.Post("/api/email/unsubscribe", h.unsubscribe)
	r.Post("/api/email/webhook", h.webhook)
}

type settings struct {
	MonthlySummary bool    `json:"monthlySummary"`
	Locale         *string `json:"locale"`
	ShowNumbers    bool    `json:"showNumbers"`
}

func (h handlers) get(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	rows, err := h.d.Q.GetEmailPreference(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("Failed to load email settings", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	user, err := h.d.Users.Get(r.Context(), uid)
	if err != nil {
		h.d.Log.Error("Failed to load user for email settings", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	out := httpx.O("address", user.PrimaryEmail(), "configured", h.svc.Configured(),
		"monthlySummary", false, "locale", nil, "showNumbers", false, "suppressed", false, "suppressedReason", nil)
	if len(rows) > 0 {
		p := rows[0]
		out.Set("monthlySummary", p.MonthlySummary).Set("locale", p.Locale).Set("showNumbers", p.ShowNumbers).
			Set("suppressed", p.SuppressedAt != nil).Set("suppressedReason", p.SuppressedReason)
	}
	httpx.JSON(w, http.StatusOK, out)
}

var settingsSchema = zod.Object(
	zod.F("monthlySummary", zod.Boolean()),
	zod.F("locale", zod.Nullable(zod.Enum(profile.SupportedLanguages...))),
	zod.F("showNumbers", zod.Boolean()),
)

func (h handlers) put(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	body, err := httpx.ReadJSON(r)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return
	}
	var in settings
	if err := zod.ParseInto(settingsSchema, body, &in); err != nil {
		var zerr *zod.Error
		if errors.As(err, &zerr) {
			httpx.ValidationError(w, zerr)
			return
		}
		httpx.Unhandled(w)
		return
	}
	if in.MonthlySummary && !h.consented(w, r, uid) {
		return
	}
	changed, err := h.d.Q.SetEmailPreference(r.Context(), uid, in.MonthlySummary, in.Locale, in.ShowNumbers)
	if err == nil && changed {
		err = h.d.Q.InsertEmailConsentEvent(r.Context(), uid, email.TopicMonthlySummary, in.MonthlySummary, "settings")
	}
	if err != nil {
		h.d.Log.Error("Failed to save email settings", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	h.get(w, r)
}

// consented answers 403 when the user has not consented to health data
// processing: the summary email is built from it.
func (h handlers) consented(w http.ResponseWriter, r *http.Request, uid string) bool {
	ok, err := consent.HasHealthDataConsent(r.Context(), h.d.Q, uid)
	if err != nil {
		httpx.Unhandled(w)
		return false
	}
	if !ok {
		httpx.JSON(w, http.StatusForbidden, httpx.O("error", "Health data consent required", "code", "CONSENT_REQUIRED"))
		return false
	}
	return true
}

// test sends the user last month's summary now, in their email settings, at
// most once per ten minutes.
func (h handlers) test(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserID(r.Context())
	if uid == "" {
		httpx.Unauthorized(w)
		return
	}
	if !h.consented(w, r, uid) {
		return
	}
	if !h.svc.Configured() {
		httpx.Error(w, http.StatusServiceUnavailable, "Email not configured")
		return
	}
	ctx := r.Context()
	rows, err := h.d.Q.GetEmailPreference(ctx, uid)
	if err != nil {
		httpx.Unhandled(w)
		return
	}
	var locale *string
	show := false
	if len(rows) > 0 {
		if rows[0].SuppressedAt != nil {
			httpx.JSON(w, http.StatusConflict, httpx.O("error", "Email to this address is suppressed", "code", "EMAIL_SUPPRESSED"))
			return
		}
		locale, show = rows[0].Locale, rows[0].ShowNumbers
	}
	lang, err := h.language(r, uid, locale)
	if err != nil {
		httpx.Unhandled(w)
		return
	}
	zone, err := usertz.Get(ctx, h.d.Q, uid)
	if err != nil {
		httpx.Unhandled(w)
		return
	}
	now := h.d.Clock()
	month := monthsummary.PreviousMonth(now, tz.LoadOrUTC(zone))
	sum, err := (&monthsummary.Service{Q: h.d.Q, Now: h.d.Clock}).Build(ctx, uid, month)
	if err != nil {
		h.d.Log.Error("Failed to build summary for test email", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	period := now.UTC().Format("2006-01-02T15:04")
	period = period[:len(period)-1]
	sent, err := h.svc.SendSummary(ctx, email.SummaryRequest{UserID: uid, Locale: lang, ShowNumbers: show,
		Summary: sum, Kind: email.KindTest, PeriodKey: period})
	switch {
	case errors.Is(err, email.ErrNoAddress):
		httpx.JSON(w, http.StatusConflict, httpx.O("error", "No email address", "code", "NO_EMAIL_ADDRESS"))
	case errors.Is(err, email.ErrOverBudget):
		httpx.Error(w, http.StatusTooManyRequests, "Try again tomorrow")
	case err != nil:
		h.d.Log.Error("Failed to send test email", "userId", uid, "error", err)
		httpx.Error(w, http.StatusBadGateway, "Email could not be sent")
	case !sent:
		httpx.Error(w, http.StatusTooManyRequests, "A test email was sent a moment ago")
	default:
		httpx.JSON(w, http.StatusAccepted, httpx.O("sent", true))
	}
}

// language is the email locale: the user's choice, else the app language.
func (h handlers) language(r *http.Request, uid string, locale *string) (string, error) {
	if locale != nil && *locale != "" {
		return *locale, nil
	}
	rows, err := h.d.Q.UserLanguages(r.Context(), []string{uid})
	if err != nil {
		return "", err
	}
	if len(rows) > 0 && rows[0].PreferredLanguage != "" {
		return rows[0].PreferredLanguage, nil
	}
	return "en", nil
}

// unsubscribe is the one-click unsubscribe: RFC 8058 posts the form
// "List-Unsubscribe=One-Click" to the URL with ?token=, the unsubscribe page
// posts {"token": ...}. It needs no session.
func (h handlers) unsubscribe(w http.ResponseWriter, r *http.Request) {
	token := r.URL.Query().Get("token")
	if token == "" && strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		var in struct {
			Token string `json:"token"`
		}
		_ = json.NewDecoder(io.LimitReader(r.Body, 4<<10)).Decode(&in)
		token = in.Token
	}
	uid, ok := h.svc.Links.Verify(token)
	if !ok {
		httpx.Error(w, http.StatusBadRequest, "Invalid unsubscribe link")
		return
	}
	rows, err := h.d.Q.UnsubscribeEmail(r.Context(), uid)
	if err == nil && len(rows) > 0 {
		err = h.d.Q.InsertEmailConsentEvent(r.Context(), uid, email.TopicMonthlySummary, false, "link")
	}
	if err != nil {
		h.d.Log.Error("Failed to unsubscribe", "userId", uid, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("unsubscribed", true))
}

// webhookEvents are the Resend events that stop email to an address.
var webhookEvents = map[string]string{
	"email.bounced":    "bounced",
	"email.complained": "complained",
	"email.suppressed": "suppressed",
}

// webhook takes Resend's bounce, complaint and suppression events: the user
// is unsubscribed and no more email goes to them until they subscribe again.
func (h handlers) webhook(w http.ResponseWriter, r *http.Request) {
	if h.d.Cfg.ResendWebhookSecret == "" {
		httpx.Error(w, http.StatusServiceUnavailable, "Webhook not configured")
		return
	}
	body, err := io.ReadAll(r.Body)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid body")
		return
	}
	if err := email.VerifyWebhook(h.d.Cfg.ResendWebhookSecret, r.Header, body, h.d.Clock()); err != nil {
		httpx.Error(w, http.StatusUnauthorized, "Invalid signature")
		return
	}
	var ev struct {
		Type string `json:"type"`
		Data struct {
			EmailID string `json:"email_id"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &ev); err != nil {
		httpx.Error(w, http.StatusBadRequest, "Invalid JSON")
		return
	}
	reason, ok := webhookEvents[ev.Type]
	if !ok || ev.Data.EmailID == "" {
		httpx.JSON(w, http.StatusOK, httpx.O("ignored", true))
		return
	}
	ctx := r.Context()
	users, err := h.d.Q.SuppressEmailByProviderID(ctx, reason, ev.Data.EmailID)
	for _, uid := range users {
		if err != nil {
			break
		}
		err = h.d.Q.InsertEmailConsentEvent(ctx, uid, email.TopicMonthlySummary, false, reason)
	}
	if err != nil {
		h.d.Log.Error("Failed to handle email webhook", "type", ev.Type, "error", err)
		httpx.Unhandled(w)
		return
	}
	httpx.JSON(w, http.StatusOK, httpx.O("suppressed", len(users)))
}
