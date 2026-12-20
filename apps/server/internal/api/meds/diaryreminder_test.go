package meds_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
)

func TestDiaryReminderSetting(t *testing.T) {
	e := newEnv(t)
	path := "/api/user/diary-reminder"
	require.Equal(t, 401, e.Do(apitest.Request{Path: path}).Status)

	// Off until the user turns it on, with a default time to offer.
	require.Equal(t, map[string]any{"enabled": false, "time": "20:00"}, e.Do(apitest.Request{Path: path, User: "u"}).Map(t))

	res := e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: map[string]any{"enabled": true, "time": "21:30"}})
	require.Equal(t, 200, res.Status)
	require.Equal(t, map[string]any{"enabled": true, "time": "21:30"}, e.Do(apitest.Request{Path: path, User: "u"}).Map(t))

	for _, body := range []map[string]any{
		{"enabled": true},
		{"enabled": true, "time": "24:00"},
		{"enabled": true, "time": "9:30"},
		{"enabled": "yes", "time": "09:30"},
	} {
		require.Equal(t, 400, e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: body}).Status, body)
	}

	// Another user's setting is their own.
	require.Equal(t, false, e.Do(apitest.Request{Path: path, User: "other"}).Map(t)["enabled"])
}

func TestDiaryReminderChangeResetsBackOff(t *testing.T) {
	e := newEnv(t)
	path := "/api/user/diary-reminder"
	e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: map[string]any{"enabled": true, "time": "20:00"}})
	_, err := e.Deps.Pool.Exec(t.Context(), `UPDATE user_outcome_settings SET diary_reminder_ignored = 7 WHERE user_id = 'u'`)
	require.NoError(t, err)

	e.Do(apitest.Request{Method: "PUT", Path: path, User: "u", Body: map[string]any{"enabled": true, "time": "19:00"}})

	var ignored int
	require.NoError(t, e.Deps.Pool.QueryRow(t.Context(), `SELECT diary_reminder_ignored FROM user_outcome_settings WHERE user_id = 'u'`).Scan(&ignored))
	require.Equal(t, 0, ignored)
}
