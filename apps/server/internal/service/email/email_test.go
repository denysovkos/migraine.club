package email_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/service/email"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
)

func TestResendSend(t *testing.T) {
	var got struct {
		auth, idem string
		body       map[string]any
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got.auth, got.idem = r.Header.Get("Authorization"), r.Header.Get("Idempotency-Key")
		b, _ := io.ReadAll(r.Body)
		require.NoError(t, json.Unmarshal(b, &got.body))
		_, _ = w.Write([]byte(`{"id":"re_123"}`))
	}))
	defer srv.Close()
	r := email.Resend{APIKey: "re_key", URL: srv.URL, HTTP: srv.Client()}
	id, err := r.Send(context.Background(), email.Message{From: "A <a@x>", To: "b@x", Subject: "S", HTML: "<p>h</p>", Text: "t",
		Headers: map[string]string{"List-Unsubscribe": "<https://x/u>"}, IdempotencyKey: "claim-1"})
	require.NoError(t, err)
	require.Equal(t, "re_123", id)
	require.Equal(t, "Bearer re_key", got.auth)
	require.Equal(t, "claim-1", got.idem)
	require.Equal(t, []any{"b@x"}, got.body["to"])
	require.Equal(t, "S", got.body["subject"])
	require.Equal(t, map[string]any{"List-Unsubscribe": "<https://x/u>"}, got.body["headers"])
}

func TestResendSendError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusUnprocessableEntity)
		_, _ = w.Write([]byte(`{"message":"bad from"}`))
	}))
	defer srv.Close()
	_, err := email.Resend{APIKey: "k", URL: srv.URL, HTTP: srv.Client()}.Send(context.Background(), email.Message{To: "b@x"})
	require.ErrorContains(t, err, "status 422")

	srv2 := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte(`{}`)) }))
	defer srv2.Close()
	_, err = email.Resend{APIKey: "k", URL: srv2.URL, HTTP: srv2.Client()}.Send(context.Background(), email.Message{To: "b@x"})
	require.ErrorContains(t, err, "no id")
}

func TestSink(t *testing.T) {
	id, err := email.Sink{}.Send(context.Background(), email.Message{IdempotencyKey: "abc"})
	require.NoError(t, err)
	require.Equal(t, "sink_abc", id)
}

func TestLinks(t *testing.T) {
	l := email.Links{Secret: "s3cret", AppURL: "https://migraine.club/"}
	tok := l.Token("user_1")
	uid, ok := l.Verify(tok)
	require.True(t, ok)
	require.Equal(t, "user_1", uid)

	other, _ := (email.Links{Secret: "s3cret"}).Verify(email.Links{Secret: "s3cret"}.Token("user_2"))
	require.Equal(t, "user_2", other)

	parts := strings.Split(tok, ".")
	forged := parts[0] + "." + strings.Split(l.Token("user_2"), ".")[1] + "." + parts[2]
	for _, bad := range []string{"", "v1", "v2." + parts[1] + "." + parts[2], forged, tok + "x", "v1.!!.!!"} {
		_, ok := l.Verify(bad)
		require.False(t, ok, bad)
	}
	_, ok = email.Links{Secret: "other"}.Verify(tok)
	require.False(t, ok, "another secret")
	_, ok = email.Links{}.Verify(email.Links{}.Token("u"))
	require.False(t, ok, "no secret never verifies")

	require.Equal(t, "https://migraine.club/api/email/unsubscribe?token="+tok, l.UnsubscribeAPI("user_1"))
	require.Equal(t, "https://migraine.club/unsubscribe?token="+tok, l.UnsubscribePage("en", "user_1"))
	require.Equal(t, "https://migraine.club/uk/unsubscribe?token="+tok, l.UnsubscribePage("uk", "user_1"))
	require.Equal(t, "https://migraine.club/de/dashboard", l.Page("de", "/dashboard"))
}

func TestVerifyWebhook(t *testing.T) {
	secret := "whsec_c2VjcmV0LWtleS1ieXRlcw=="
	now := time.Unix(1_800_000_000, 0)
	body := []byte(`{"type":"email.bounced"}`)
	h := http.Header{}
	h.Set("svix-id", "msg_1")
	h.Set("svix-timestamp", "1800000000")
	h.Set("svix-signature", "v1,AAAA "+email.SignWebhook(secret, "msg_1", now, body))
	require.NoError(t, email.VerifyWebhook(secret, h, body, now))
	require.NoError(t, email.VerifyWebhook(secret, h, body, now.Add(4*time.Minute)))

	require.ErrorIs(t, email.VerifyWebhook(secret, h, []byte(`{"type":"x"}`), now), email.ErrBadSignature)
	require.ErrorIs(t, email.VerifyWebhook(secret, h, body, now.Add(6*time.Minute)), email.ErrBadSignature, "too old")
	require.ErrorIs(t, email.VerifyWebhook("whsec_b3RoZXI=", h, body, now), email.ErrBadSignature)
	require.ErrorIs(t, email.VerifyWebhook("", h, body, now), email.ErrBadSignature)
	h.Del("svix-id")
	require.ErrorIs(t, email.VerifyWebhook(secret, h, body, now), email.ErrBadSignature)
}

func summary() monthsummary.Summary {
	return monthsummary.Summary{Month: "2026-11",
		Totals:   monthsummary.Counts{MigraineDays: 4, HeadacheDays: 7, AcuteMedicationDays: 3, RecordedDays: 25, TotalDays: 30},
		Baseline: &monthsummary.Baseline{Months: 3, MigraineDays: 6.5, HeadacheDays: 7, AcuteMedicationDays: 2},
		Change:   &monthsummary.Change{MigraineDays: -2.5, HeadacheDays: 0, AcuteMedicationDays: 1},
	}
}

func TestRenderSummaryWithNumbers(t *testing.T) {
	l := email.Links{Secret: "s", AppURL: "https://migraine.club"}
	r, err := email.RenderSummary(l, email.SummaryInput{Locale: "en", UserID: "u1", FirstName: "Ann", ShowNumbers: true, Summary: summary()})
	require.NoError(t, err)
	require.Equal(t, "November 2026: your monthly summary", r.Subject)
	for _, want := range []string{"Hi Ann,", "Migraine days", "2.5 fewer than your usual 6.5", "About your usual 7",
		"1 more than your usual 2", "Diary filled in on 25 of 30 days.",
		"https://migraine.club/dashboard/reports/monthly?month=2026-11", "https://migraine.club/unsubscribe?token=" + l.Token("u1")} {
		require.Contains(t, r.Text, want)
	}
	require.Contains(t, r.HTML, `lang="en"`)
	require.Contains(t, r.HTML, "2.5 fewer than your usual 6.5")
	require.NotContains(t, r.HTML, "This is the test email")
}

func TestRenderSummaryPrivate(t *testing.T) {
	l := email.Links{Secret: "s", AppURL: "https://migraine.club"}
	r, err := email.RenderSummary(l, email.SummaryInput{Locale: "uk", UserID: "u1", Test: true, Summary: summary()})
	require.NoError(t, err)
	require.Equal(t, "Листопад 2026: ваш місячний підсумок", r.Subject)
	require.Contains(t, r.Text, "Вітаємо,")
	require.Contains(t, r.Text, "Це тестовий лист")
	require.Contains(t, r.Text, "https://migraine.club/uk/dashboard/reports/monthly?month=2026-11")
	require.NotContains(t, r.Text, "Дні мігрені", "no counts unless the user chose to show them")
	require.NotContains(t, r.HTML, "Щоденник заповнено")
}

func TestRenderSummaryNoBaselineAndEscaping(t *testing.T) {
	s := summary()
	s.Baseline, s.Change = nil, nil
	r, err := email.RenderSummary(email.Links{Secret: "s", AppURL: "https://x"},
		email.SummaryInput{Locale: "de", UserID: "u", FirstName: "<b>Eve</b>", ShowNumbers: true, Summary: s})
	require.NoError(t, err)
	require.Contains(t, r.Text, "Noch nichts Früheres zum Vergleichen")
	require.NotContains(t, r.HTML, "<b>Eve</b>")
	require.Contains(t, r.HTML, "&lt;b&gt;Eve&lt;/b&gt;")
}

func TestRenderSummaryEveryLocale(t *testing.T) {
	for _, loc := range []string{"en", "de", "es", "fr", "it", "pl", "pt", "uk"} {
		r, err := email.RenderSummary(email.Links{Secret: "s", AppURL: "https://x"},
			email.SummaryInput{Locale: loc, UserID: "u", ShowNumbers: true, Summary: summary()})
		require.NoError(t, err, loc)
		require.NotContains(t, r.Subject, "Email.", loc)
		require.NotContains(t, r.Text, "Email.", loc)
		require.Contains(t, r.Subject, "2026", loc)
	}
}
