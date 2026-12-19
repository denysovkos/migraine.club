package emailapi_test

import (
	"net/http"
	"net/url"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/api/emailapi"
	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/app"
	"github.com/denysovkos/migraine.club/internal/service/email"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

const webhookSecret = "whsec_c2VjcmV0LWtleS1ieXRlcw=="

var now = time.Date(2026, 12, 2, 12, 0, 0, 0, time.UTC)

func newEnv(t *testing.T) *apitest.Env {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		d.Cfg.ResendWebhookSecret = webhookSecret
		d.Now = func() time.Time { return now }
		r := chi.NewRouter()
		emailapi.Mount(r, d)
		return r
	})
	for _, u := range []string{"u", "other", "noconsent"} {
		fixture.User(t, e.Deps.Pool, u)
	}
	fixture.Consents(t, e.Deps.Pool, "u")
	fixture.Consents(t, e.Deps.Pool, "other")
	return e
}

func put(e *apitest.Env, user string, body any) apitest.Response {
	return e.Do(apitest.Request{Method: http.MethodPut, Path: "/api/user/email", User: user, Body: body})
}

func TestSettings(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/user/email"}).Status)
	require.Equal(t, 401, put(e, "", map[string]any{"monthlySummary": true, "locale": nil, "showNumbers": false}).Status)

	res := e.Do(apitest.Request{Path: "/api/user/email", User: "u"})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, map[string]any{"address": "e2e@test.local", "configured": true, "monthlySummary": false,
		"locale": nil, "showNumbers": false, "suppressed": false, "suppressedReason": nil}, res.Map(t), "email is opt-in")

	for _, bad := range []any{map[string]any{}, map[string]any{"monthlySummary": "yes", "locale": nil, "showNumbers": false},
		map[string]any{"monthlySummary": true, "locale": "xx", "showNumbers": false},
		map[string]any{"monthlySummary": true, "locale": nil}} {
		require.Equal(t, 400, put(e, "u", bad).Status, bad)
	}
	require.Equal(t, 400, e.Do(apitest.Request{Method: http.MethodPut, Path: "/api/user/email", User: "u", Raw: "{"}).Status)
	require.Equal(t, 403, put(e, "noconsent", map[string]any{"monthlySummary": true, "locale": nil, "showNumbers": false}).Status)
	require.Equal(t, 200, put(e, "noconsent", map[string]any{"monthlySummary": false, "locale": "de", "showNumbers": false}).Status,
		"settings without subscribing need no consent")

	res = put(e, "u", map[string]any{"monthlySummary": true, "locale": "uk", "showNumbers": true})
	require.Equal(t, 200, res.Status, string(res.Body))
	m := res.Map(t)
	require.Equal(t, true, m["monthlySummary"])
	require.Equal(t, "uk", m["locale"])
	require.Equal(t, true, m["showNumbers"])
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_consent_event WHERE user_id = 'u' AND subscribed AND source = 'settings' AND topic = 'monthly_summary'`))

	// Changing only the language records no consent event.
	require.Equal(t, 200, put(e, "u", map[string]any{"monthlySummary": true, "locale": nil, "showNumbers": true}).Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_consent_event WHERE user_id = 'u'`))
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM email_preference WHERE user_id = 'other'`), "another user is untouched")

	require.Equal(t, 200, put(e, "u", map[string]any{"monthlySummary": false, "locale": nil, "showNumbers": true}).Status)
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_consent_event WHERE user_id = 'u' AND NOT subscribed`))
}

func TestTestEmail(t *testing.T) {
	e := newEnv(t)
	post := func(user string) apitest.Response {
		return e.Do(apitest.Request{Method: http.MethodPost, Path: "/api/user/email/test", User: user})
	}
	require.Equal(t, 401, post("").Status)
	require.Equal(t, 403, post("noconsent").Status)
	res := post("u")
	require.Equal(t, 202, res.Status, string(res.Body))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_send WHERE user_id = 'u' AND kind = 'test' AND status = 'sent' AND provider_id LIKE 'sink_%'`))
	require.Equal(t, 429, post("u").Status, "one test email per ten minutes")
	require.Equal(t, 202, post("other").Status)

	e.Exec(`INSERT INTO email_preference (user_id, suppressed_at) VALUES ('other', now()) ON CONFLICT (user_id) DO UPDATE SET suppressed_at = now()`)
	e.Exec(`DELETE FROM email_send WHERE user_id = 'other'`)
	require.Equal(t, 409, post("other").Status)
}

func TestUnsubscribe(t *testing.T) {
	e := newEnv(t)
	for _, u := range []string{"u", "other"} {
		require.Equal(t, 200, put(e, u, map[string]any{"monthlySummary": true, "locale": nil, "showNumbers": false}).Status)
	}
	links := email.Links{Secret: emailapi.E2ELinkSecret}

	for _, bad := range []string{"", "nope", (email.Links{Secret: "other"}).Token("u")} {
		res := e.Do(apitest.Request{Method: http.MethodPost, Path: "/api/email/unsubscribe?token=" + url.QueryEscape(bad)})
		require.Equal(t, 400, res.Status, bad)
	}

	// RFC 8058 one-click: a form post to the List-Unsubscribe address, no session.
	res := e.Do(apitest.Request{Method: http.MethodPost, Path: "/api/email/unsubscribe?token=" + url.QueryEscape(links.Token("u")),
		Raw: "List-Unsubscribe=One-Click", Headers: map[string]string{"Content-Type": "application/x-www-form-urlencoded"}})
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM email_preference WHERE user_id = 'u' AND monthly_summary`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_preference WHERE user_id = 'other' AND monthly_summary`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_consent_event WHERE user_id = 'u' AND NOT subscribed AND source = 'link'`))

	// The page posts the token as JSON; repeating it is harmless.
	for range 2 {
		res = e.Do(apitest.Request{Method: http.MethodPost, Path: "/api/email/unsubscribe", Body: map[string]any{"token": links.Token("other")},
			Headers: map[string]string{"Content-Type": "application/json"}})
		require.Equal(t, 200, res.Status)
	}
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM email_preference WHERE monthly_summary`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_consent_event WHERE user_id = 'other' AND source = 'link'`))
}

func TestWebhook(t *testing.T) {
	e := newEnv(t)
	for _, u := range []string{"u", "other"} {
		require.Equal(t, 200, put(e, u, map[string]any{"monthlySummary": true, "locale": nil, "showNumbers": false}).Status)
	}
	e.Exec(`INSERT INTO email_send (user_id, kind, period_key, status, provider_id) VALUES ('u', 'monthly_summary', '2026-11', 'sent', 're_u'), ('other', 'monthly_summary', '2026-11', 'sent', 're_other')`)

	hook := func(body, sig string) apitest.Response {
		return e.Do(apitest.Request{Method: http.MethodPost, Path: "/api/email/webhook", Raw: body, Headers: map[string]string{
			"svix-id": "msg_1", "svix-timestamp": "1796040000", "svix-signature": sig, "Content-Type": "application/json"}})
	}
	sign := func(body string) string {
		return email.SignWebhook(webhookSecret, "msg_1", time.Unix(1796040000, 0), []byte(body))
	}
	now = time.Unix(1796040000, 0).UTC()

	bounced := `{"type":"email.bounced","data":{"email_id":"re_u"}}`
	require.Equal(t, 401, hook(bounced, "v1,AAAA").Status)
	require.Equal(t, 401, hook(bounced, sign(`{"type":"email.bounced","data":{"email_id":"re_other"}}`)).Status)

	res := hook(bounced, sign(bounced))
	require.Equal(t, 200, res.Status, string(res.Body))
	require.Equal(t, 1.0, res.Map(t)["suppressed"])
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_preference WHERE user_id = 'u' AND NOT monthly_summary AND suppressed_at IS NOT NULL AND suppressed_reason = 'bounced'`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_preference WHERE user_id = 'other' AND monthly_summary AND suppressed_at IS NULL`))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM email_consent_event WHERE user_id = 'u' AND source = 'bounced'`))

	delivered := `{"type":"email.delivered","data":{"email_id":"re_other"}}`
	res = hook(delivered, sign(delivered))
	require.Equal(t, 200, res.Status)
	require.Equal(t, true, res.Map(t)["ignored"])

	unknown := `{"type":"email.complained","data":{"email_id":"re_nobody"}}`
	require.Equal(t, 0.0, hook(unknown, sign(unknown)).Map(t)["suppressed"])

	// The user's GET shows the suppression; subscribing again clears it.
	m := e.Do(apitest.Request{Path: "/api/user/email", User: "u"}).Map(t)
	require.Equal(t, true, m["suppressed"])
	require.Equal(t, "bounced", m["suppressedReason"])
	require.Equal(t, false, m["monthlySummary"])
	m = put(e, "u", map[string]any{"monthlySummary": true, "locale": nil, "showNumbers": false}).Map(t)
	require.Equal(t, false, m["suppressed"])
	require.Equal(t, true, m["monthlySummary"])
}

func TestWebhookNotConfigured(t *testing.T) {
	e := apitest.New(t, func(d *app.Deps) http.Handler {
		r := chi.NewRouter()
		emailapi.Mount(r, d)
		return r
	})
	require.Equal(t, 503, e.Do(apitest.Request{Method: http.MethodPost, Path: "/api/email/webhook", Raw: "{}"}).Status)
}
