// Package supply tracks how much of an acute medication is left and how many
// doses of it were taken this calendar month against a monthly cap.
package supply

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/httpx"
	"github.com/denysovkos/migraine.club/internal/jsontime"
	"github.com/denysovkos/migraine.club/internal/service/usertz"
	"github.com/denysovkos/migraine.club/internal/tz"
	"github.com/denysovkos/migraine.club/internal/zod"
)

// Bounds of the settings.
const (
	MaxStock     = 9999
	MaxThreshold = 999
	MaxLimit     = 999
)

// Schema is the body of PUT /api/user-medications/{id}/supply. A missing key
// keeps the stored value, null stops tracking it. A stock count is what the
// user counted just now.
var Schema = zod.Object(
	zod.F("stockCount", zod.Optional(zod.Nullable(zod.Number().Int().Min(0).Max(MaxStock)))),
	zod.F("lowStockThreshold", zod.Optional(zod.Nullable(zod.Number().Int().Min(0).Max(MaxThreshold)))),
	zod.F("monthlyDoseLimit", zod.Optional(zod.Nullable(zod.Number().Int().Min(1).Max(MaxLimit)))),
)

// ErrNotFound means no such medication for this user.
var ErrNotFound = errors.New("medication not found")

// Monthly status levels.
const (
	StatusOK          = "ok"
	StatusApproaching = "approaching"
	StatusReached     = "reached"
)

// MonthlyStatus compares doses used this month with the cap: reached at the
// cap, approaching from 80% of it (as the MOH counters do).
func MonthlyStatus(used, limit int) string {
	switch {
	case used >= limit:
		return StatusReached
	case used*5 >= limit*4:
		return StatusApproaching
	}
	return StatusOK
}

// Remaining is what is left of a counted stock, never below zero.
func Remaining(counted, dosesSince int) int {
	return max(0, counted-dosesSince)
}

// IsLow reports whether the stock is at or below its threshold (zero when unset).
func IsLow(remaining int, threshold *int32) bool {
	t := 0
	if threshold != nil {
		t = int(*threshold)
	}
	return remaining <= t
}

// MonthBounds is the calendar month around now in the zone, as UTC instants.
func MonthBounds(now time.Time, zone string) (time.Time, time.Time) {
	loc := tz.LoadOrUTC(zone)
	l := now.In(loc)
	start := time.Date(l.Year(), l.Month(), 1, 0, 0, 0, 0, loc)
	return start, start.AddDate(0, 1, 0)
}

// Service reads and writes supply settings.
type Service struct {
	Q   *q.Queries
	Now func() time.Time
}

func (s *Service) rows(ctx context.Context, uid string, id *string) ([]q.MedicationSupplyRowsRow, string, error) {
	zone, err := usertz.Get(ctx, s.Q, uid)
	if err != nil {
		return nil, "", err
	}
	start, end := MonthBounds(s.Now(), zone)
	rows, err := s.Q.MedicationSupplyRows(ctx, jsontime.New(start), jsontime.New(end), uid, id)
	return rows, start.In(tz.LoadOrUTC(zone)).Format("2006-01"), err
}

// List is every medication with a stock or a monthly cap.
func (s *Service) List(ctx context.Context, uid string) (*httpx.Object, error) {
	rows, month, err := s.rows(ctx, uid, nil)
	if err != nil {
		return nil, err
	}
	meds := make([]any, 0, len(rows))
	for _, r := range rows {
		meds = append(meds, entry(r))
	}
	return httpx.O("month", month, "medications", meds), nil
}

// Update applies a parsed body to one of the user's medications and returns
// its supply entry.
func (s *Service) Update(ctx context.Context, uid, id string, body map[string]any) (*httpx.Object, error) {
	cur, err := s.Q.MedicationSupplySettings(ctx, uid, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	p := q.SetMedicationSupplyParams{
		StockCount: cur.StockCount, StockCountedAt: cur.StockCountedAt,
		LowStockThreshold: cur.LowStockThreshold, MonthlyDoseLimit: cur.MonthlyDoseLimit,
		UserID: uid, ID: id,
	}
	if v, ok := body["stockCount"]; ok {
		if v == nil {
			p.StockCount, p.StockCountedAt = nil, nil
		} else {
			n := int32(v.(float64))
			p.StockCount, p.StockCountedAt = &n, jsontime.Ptr(s.Now())
		}
	}
	if v, ok := body["lowStockThreshold"]; ok {
		p.LowStockThreshold = intPtr(v)
	}
	if v, ok := body["monthlyDoseLimit"]; ok {
		p.MonthlyDoseLimit = intPtr(v)
	}
	if p.StockCount == nil {
		// A threshold means nothing without a stock to compare it with.
		p.LowStockThreshold = nil
	}
	if err := s.Q.SetMedicationSupply(ctx, p); err != nil {
		return nil, err
	}
	rows, _, err := s.rows(ctx, uid, &id)
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, ErrNotFound
	}
	return entry(rows[0]), nil
}

func intPtr(v any) *int32 {
	if v == nil {
		return nil
	}
	n := int32(v.(float64))
	return &n
}

func entry(r q.MedicationSupplyRowsRow) *httpx.Object {
	label := "Medication"
	switch {
	case r.CustomName != nil && *r.CustomName != "":
		label = *r.CustomName
	case r.CanonicalName != nil && *r.CanonicalName != "":
		label = *r.CanonicalName
	}
	var stock, monthly any
	if r.StockCount != nil {
		left := Remaining(int(*r.StockCount), int(r.DosesSinceCount))
		stock = httpx.O("remaining", left, "counted", *r.StockCount, "countedAt", r.StockCountedAt,
			"lowThreshold", r.LowStockThreshold, "low", IsLow(left, r.LowStockThreshold))
	}
	if r.MonthlyDoseLimit != nil {
		limit, used := int(*r.MonthlyDoseLimit), int(r.DosesThisMonth)
		monthly = httpx.O("limit", limit, "used", used, "remaining", max(0, limit-used), "status", MonthlyStatus(used, limit))
	}
	return httpx.O("userMedicationId", r.ID, "label", label, "medicationClass", r.MedicationClass,
		"stock", stock, "monthly", monthly)
}
