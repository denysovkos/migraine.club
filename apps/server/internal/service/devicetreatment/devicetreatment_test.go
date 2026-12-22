package devicetreatment

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/i18n"
	"github.com/denysovkos/migraine.club/internal/jsontime"
)

func strp(s string) *string { return &s }

func TestReports(t *testing.T) {
	at := func(day, hour int) jsontime.Time {
		return jsontime.New(time.Date(2026, 5, day, hour, 0, 0, 0, time.UTC))
	}
	got := Reports([]Session{
		{Kind: "other", CustomName: strp("TENS"), Purpose: "acute", UsedAt: at(1, 8)},
		{Kind: "cefaly", Purpose: "acute", UsedAt: at(1, 9), Helped: strp("yes")},
		{Kind: "cefaly", Purpose: "acute", UsedAt: at(1, 23), Helped: strp("partly")}, // 2 May in Berlin
		{Kind: "cefaly", Purpose: "acute", UsedAt: at(2, 9), Helped: strp("no")},
		{Kind: "cefaly", Purpose: "preventive", UsedAt: at(3, 20), Helped: strp("yes")}, // not a verdict on attacks
		{Kind: "other", CustomName: strp("tens"), Purpose: "acute", UsedAt: at(1, 12)},
	}, "Europe/Berlin")
	require.Equal(t, []Report{
		{Kind: "cefaly", Sessions: 4, Days: 3, Acute: 3, Answered: 3, Helped: 1, Partly: 1},
		{Kind: "other", CustomName: strp("TENS"), Sessions: 2, Days: 1, Acute: 2},
	}, got)
	require.Equal(t, []Report{}, Reports(nil, "UTC"))
}

func TestName(t *testing.T) {
	de, err := i18n.New("de", "Push")
	require.NoError(t, err)
	require.Equal(t, "Cefaly", Name(de, "cefaly", nil))
	require.Equal(t, "TENS", Name(de, "other", strp("TENS")))
	require.Equal(t, "die Nervenblockade", Name(de, "nerve_block", nil))
}
