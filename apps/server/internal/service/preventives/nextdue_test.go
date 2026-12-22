package preventives

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestNextDue(t *testing.T) {
	botox := Plan{Kind: "injection", ScheduleType: "every_n_weeks", Payload: map[string]any{"n": 12.0}, StartDate: "2026-01-05", Status: "active"}
	with := func(f func(*Plan)) Plan { p := botox; f(&p); return p }
	for _, c := range []struct {
		name, last, today, want string
		plan                    Plan
	}{
		{"nothing logged: the schedule's next date", "", "2026-02-01", "2026-03-30", botox},
		{"nothing logged, on the day itself", "", "2026-03-30", "2026-03-30", botox},
		{"not started yet", "", "2025-12-01", "2026-01-05", botox},
		{"a week late moves the next one", "2026-04-06", "2026-05-01", "2026-06-29", botox},
		{"overdue stays in the past", "2026-01-05", "2026-04-10", "2026-03-30", botox},
		{"a new start date wins over an older injection", "2025-10-01", "2026-01-02", "2026-01-05", botox},
		{"an infusion counts too", "2026-01-05", "2026-02-01", "2026-03-30", with(func(p *Plan) { p.Kind = "infusion" })},
		{"a monthly injection keeps its schedule", "", "2026-02-01", "", with(func(p *Plan) { p.Payload = map[string]any{"n": 4.0} })},
		{"a tablet has no appointment", "", "2026-02-01", "", with(func(p *Plan) { p.Kind = "oral" })},
		{"a stopped plan has no next date", "", "2026-02-01", "", with(func(p *Plan) { p.Status = "stopped" })},
	} {
		got, ok := NextDue(c.plan, c.last, c.today)
		require.Equal(t, c.want, got, c.name)
		require.Equal(t, c.want != "", ok, c.name)
	}
}
