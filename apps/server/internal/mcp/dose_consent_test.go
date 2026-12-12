package mcp

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/service/meds"
	"github.com/denysovkos/migraine.club/internal/testdb"
	"github.com/denysovkos/migraine.club/internal/testdb/fixture"
)

// log_medication_dose writes nothing for a user without health-data consent:
// no custom medication, no preventive intake, no acute dose.
func TestLogMedicationDoseNeedsConsent(t *testing.T) {
	pool := testdb.New(t)
	qs := q.New(pool)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	srv, err := NewServer(Services{Meds: &meds.Service{Q: qs, Log: log, Now: time.Now}}, qs, log, time.Now)
	require.NoError(t, err)
	run := srv.tools["log_medication_dose"].run
	ctx := context.Background()

	fixture.User(t, pool, "consented")
	fixture.Consents(t, pool, "consented")
	fixture.User(t, pool, "none")
	var ownMed, theirMed string
	require.NoError(t, pool.QueryRow(ctx, `INSERT INTO user_medications (user_id, custom_name, is_acute) VALUES ('consented', 'Magnesium', false) RETURNING id`).Scan(&ownMed))
	require.NoError(t, pool.QueryRow(ctx, `INSERT INTO user_medications (user_id, custom_name, is_acute) VALUES ('none', 'Magnesium', false) RETURNING id`).Scan(&theirMed))

	count := func(user string) (meds, intakes, doses int) {
		require.NoError(t, pool.QueryRow(ctx, `SELECT
			(SELECT count(*) FROM user_medications WHERE user_id = $1),
			(SELECT count(*) FROM medication_intakes WHERE user_id = $1),
			(SELECT count(*) FROM acute_doses WHERE user_id = $1)`, user).Scan(&meds, &intakes, &doses))
		return
	}

	for name, args := range map[string]map[string]any{
		"preventive medication": {"userMedicationId": theirMed},
		"new custom medication": {"medicationName": "Ibuprofen"},
	} {
		_, err := run(ctx, args, toolCtx{UserID: "none"})
		var de *meds.DoseError
		require.ErrorAs(t, err, &de, name)
		require.Equal(t, "CONSENT_REQUIRED", de.Code, name)
		m, i, d := count("none")
		require.Equal(t, []int{1, 0, 0}, []int{m, i, d}, "%s: nothing written beyond the seeded medication", name)
	}

	res, err := run(ctx, map[string]any{"userMedicationId": ownMed}, toolCtx{UserID: "consented"})
	require.NoError(t, err)
	require.Equal(t, "Logged as a preventive/other intake.", res.Summary)
	_, i, _ := count("consented")
	require.Equal(t, 1, i)
}
