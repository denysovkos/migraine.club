package preventives

import (
	"context"
)

// ClinicWeeks is from how many weeks between injections or infusions the
// next one is counted from the last one given. These are given in a practice
// (onabotulinumtoxinA, eptinezumab) or few enough a year that a late one
// moves every later one.
const ClinicWeeks = 8

// IsLongInterval reports whether p is an injection or infusion given every
// ClinicWeeks weeks or more.
func IsLongInterval(p Plan) bool { return isWindowed(p) && parseEveryN(p.Payload) >= ClinicWeeks }

// NextDue is the day the next injection or infusion of a long-interval plan
// is due: the interval after lastTaken, or when nothing was logged since the
// plan's start date, the first date of the schedule from today on. It can be
// in the past, when the last one is overdue. ok is false for other plans.
func NextDue(p Plan, lastTaken, today string) (date string, ok bool) {
	if !IsLongInterval(p) || p.Status != "active" {
		return "", false
	}
	n := parseEveryN(p.Payload)
	if lastTaken != "" && lastTaken >= p.StartDate {
		t, ok := addWeeks(civil(lastTaken), n)
		return ymd(t), ok
	}
	due := p.StartDate
	for due < today {
		t, ok := addWeeks(civil(due), n)
		if !ok {
			return "", false
		}
		due = ymd(t)
	}
	return due, true
}

// DaysUntil is the number of days from one local date to another.
func DaysUntil(from, to string) int { return daysBetween(civil(from), civil(to)) }

func nextDueJSON(p Plan, lastTaken, today string) any {
	if d, ok := NextDue(p, lastTaken, today); ok {
		return d
	}
	return nil
}

// lastTaken is the last day each of the user's plans was logged as taken.
func (s *Service) lastTaken(ctx context.Context, uid string) (map[string]string, error) {
	rows, err := s.Q.LastTakenDates(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := map[string]string{}
	for _, r := range rows {
		out[r.PlanID] = r.LocalDate
	}
	return out, nil
}
