// Package email sends the monthly summary email through Resend: the sender,
// the signed unsubscribe links, the webhook signature check and the
// templates.
package email

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
)

// ResendURL is Resend's send endpoint.
const ResendURL = "https://api.resend.com/emails"

// Message is one email to one address.
type Message struct {
	From    string
	To      string
	Subject string
	HTML    string
	Text    string
	Headers map[string]string
	// IdempotencyKey makes a retried send deliver one email.
	IdempotencyKey string
}

// Sender delivers a message and returns the provider's id for it.
type Sender interface {
	Send(ctx context.Context, m Message) (string, error)
}

// ErrNotConfigured is returned when there is no API key and no sink.
var ErrNotConfigured = errors.New("email not configured")

// Resend sends through the Resend HTTP API.
type Resend struct {
	APIKey string
	HTTP   *http.Client
	URL    string
}

type resendBody struct {
	From    string            `json:"from"`
	To      []string          `json:"to"`
	Subject string            `json:"subject"`
	HTML    string            `json:"html"`
	Text    string            `json:"text"`
	Headers map[string]string `json:"headers,omitempty"`
}

// Send posts the message; any status but 2xx is an error.
func (r Resend) Send(ctx context.Context, m Message) (string, error) {
	body, err := json.Marshal(resendBody{From: m.From, To: []string{m.To}, Subject: m.Subject, HTML: m.HTML, Text: m.Text, Headers: m.Headers})
	if err != nil {
		return "", err
	}
	url := r.URL
	if url == "" {
		url = ResendURL
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+r.APIKey)
	req.Header.Set("Content-Type", "application/json")
	if m.IdempotencyKey != "" {
		req.Header.Set("Idempotency-Key", m.IdempotencyKey)
	}
	client := r.HTTP
	if client == nil {
		client = http.DefaultClient
	}
	res, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 64<<10))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return "", fmt.Errorf("resend: status %d: %s", res.StatusCode, strings.TrimSpace(string(raw)))
	}
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(raw, &out); err != nil || out.ID == "" {
		return "", fmt.Errorf("resend: no id in response")
	}
	return out.ID, nil
}

// Sink records nothing and delivers nothing: the e2e build sends through it,
// and the email_send row is what tests look at.
type Sink struct{}

// Send returns an id made from the idempotency key.
func (Sink) Send(_ context.Context, m Message) (string, error) {
	return "sink_" + m.IdempotencyKey, nil
}
