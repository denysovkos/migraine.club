// Package activation counts, for the admin, how many new accounts log a first
// entry and come back, by where they came from. It returns totals only.
package activation

import (
	"context"
	"time"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
)

// MinGroup is the smallest number of accounts shown as a source of its own.
// Smaller ones are added up, so a rare tag does not point at a person.
const MinGroup = 5

const day = 24 * time.Hour

// Kinds of a Source.
const (
	Tagged   = "tagged"   // the link named its source
	Untagged = "untagged" // no tag, or an account from before tags were stored
	Small    = "small"    // all groups below MinGroup together
)

// Counts are the numbers of one group. Returned counts among ReturnEligible,
// Week4Active among Week4Eligible: accounts old enough to have done it.
type Counts struct {
	Accounts       int32 `json:"accounts"`
	FirstEntry     int32 `json:"firstEntry"`
	ReturnEligible int32 `json:"returnEligible"`
	Returned       int32 `json:"returned"`
	Week4Eligible  int32 `json:"week4Eligible"`
	Week4Active    int32 `json:"week4Active"`
}

func (c *Counts) add(o Counts) {
	c.Accounts += o.Accounts
	c.FirstEntry += o.FirstEntry
	c.ReturnEligible += o.ReturnEligible
	c.Returned += o.Returned
	c.Week4Eligible += o.Week4Eligible
	c.Week4Active += o.Week4Active
}

// Source is one row of the report. Name is set for tagged sources only.
type Source struct {
	Kind string  `json:"kind"`
	Name *string `json:"name"`
	Counts
}

// Report covers the accounts created in the last Days days.
type Report struct {
	Days     int      `json:"days"`
	MinGroup int      `json:"minGroup"`
	Total    Counts   `json:"total"`
	Sources  []Source `json:"sources"`
}

// Service builds the report.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
	// Excluded are test accounts; staff are always left out.
	Excluded []string
}

// Report counts the accounts of the last days days.
func (s *Service) Report(ctx context.Context, days int) (Report, error) {
	now := s.Now().UTC()
	// A nil slice would reach SQL as NULL, which excludes everyone.
	excluded := append([]string{}, s.Excluded...)
	at := func(d int) jsontime.Time { return jsontime.New(now.Add(-time.Duration(d) * day)) }
	rows, err := s.Q.ActivationBySource(ctx, at(7), at(28), at(days), excluded)
	if err != nil {
		return Report{}, err
	}

	res := Report{Days: days, MinGroup: MinGroup, Sources: []Source{}}
	small := Source{Kind: Small}
	for _, r := range rows {
		c := Counts{r.Accounts, r.FirstEntry, r.ReturnEligible, r.Returned, r.Week4Eligible, r.Week4Active}
		res.Total.add(c)
		switch {
		case r.Accounts < MinGroup:
			small.add(c)
		case r.SignupSource == nil:
			res.Sources = append(res.Sources, Source{Kind: Untagged, Counts: c})
		default:
			res.Sources = append(res.Sources, Source{Kind: Tagged, Name: r.SignupSource, Counts: c})
		}
	}
	if small.Accounts > 0 {
		res.Sources = append(res.Sources, small)
	}
	return res, nil
}
