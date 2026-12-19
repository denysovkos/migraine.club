package email

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/denysovkos/migraine.club/internal/auth"
	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/monthsummary"
)

// Kinds of email, as email_send.kind.
const (
	KindMonthlySummary = "monthly_summary"
	KindTest           = "test"
	// TopicMonthlySummary is email_consent_event.topic for the summary.
	TopicMonthlySummary = "monthly_summary"
)

// DailyBudget is how many emails go out per UTC day. Resend's free plan
// allows 100; the rest is kept for test emails and retries.
const DailyBudget = 90

// ErrNoAddress is returned when the user has no primary email address.
var ErrNoAddress = errors.New("user has no email address")

// ErrOverBudget is returned once today's budget is spent.
var ErrOverBudget = errors.New("daily email budget spent")

// Service sends the app's emails.
type Service struct {
	Q      *q.Queries
	Users  auth.Users
	Sender Sender
	Links  Links
	From   string
	Log    *slog.Logger
	Now    func() time.Time
}

// Configured is whether email can be sent at all.
func (s *Service) Configured() bool {
	return s != nil && s.Sender != nil && s.From != "" && s.Links.Secret != ""
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}

// BudgetLeft is how many emails may still go out today (UTC).
func (s *Service) BudgetLeft(ctx context.Context) (int, error) {
	n := s.now().UTC()
	day := time.Date(n.Year(), n.Month(), n.Day(), 0, 0, 0, 0, time.UTC)
	sent, err := s.Q.CountEmailsSince(ctx, jsontime.New(day))
	if err != nil {
		return 0, err
	}
	return DailyBudget - int(sent), nil
}

// SummaryRequest is one monthly summary email to send.
type SummaryRequest struct {
	UserID      string
	Locale      string
	ShowNumbers bool
	Summary     monthsummary.Summary
	// Kind and PeriodKey claim the email: one per user, kind and period.
	Kind      string
	PeriodKey string
}

// SendSummary claims the email, renders it and sends it. It returns false
// with no error when the email was already claimed. A failed send gives the
// claim back so a later run tries again.
func (s *Service) SendSummary(ctx context.Context, r SummaryRequest) (bool, error) {
	if !s.Configured() {
		return false, ErrNotConfigured
	}
	left, err := s.BudgetLeft(ctx)
	if err != nil {
		return false, err
	}
	if left <= 0 {
		return false, ErrOverBudget
	}
	user, err := s.Users.Get(ctx, r.UserID)
	if err != nil {
		return false, err
	}
	to := user.PrimaryEmail()
	if to == "" {
		return false, ErrNoAddress
	}
	ids, err := s.Q.ClaimEmailSend(ctx, r.UserID, r.Kind, r.PeriodKey)
	if err != nil || len(ids) == 0 {
		return false, err
	}
	id := ids[0]
	first := ""
	if user.FirstName != nil {
		first = *user.FirstName
	}
	msg, err := RenderSummary(s.Links, SummaryInput{Locale: r.Locale, UserID: r.UserID, FirstName: first,
		ShowNumbers: r.ShowNumbers, Test: r.Kind == KindTest, Summary: r.Summary})
	if err != nil {
		s.release(ctx, id)
		return false, err
	}
	providerID, err := s.Sender.Send(ctx, Message{
		From: s.From, To: to, Subject: msg.Subject, HTML: msg.HTML, Text: msg.Text,
		Headers: map[string]string{
			"List-Unsubscribe":      "<" + s.Links.UnsubscribeAPI(r.UserID) + ">",
			"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
		},
		IdempotencyKey: id,
	})
	if err != nil {
		s.release(ctx, id)
		return false, err
	}
	if err := s.Q.MarkEmailSent(ctx, &providerID, id); err != nil {
		return true, err
	}
	return true, nil
}

func (s *Service) release(ctx context.Context, id string) {
	if err := s.Q.ReleaseEmailSend(context.WithoutCancel(ctx), id); err != nil && s.Log != nil {
		s.Log.Error("Failed to release email claim", "error", err, "emailId", id)
	}
}
