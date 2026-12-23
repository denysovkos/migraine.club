package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
)

func TestSecurityTxt(t *testing.T) {
	now := func() time.Time { return time.Date(2026, 12, 23, 20, 0, 0, 0, time.UTC) }
	get := func(appURL string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		securityTxt(appURL, now)(w, httptest.NewRequest(http.MethodGet, "/.well-known/security.txt", nil))
		return w
	}

	w := get("https://www.migraine.club/")
	require.Equal(t, http.StatusOK, w.Code)
	require.Equal(t, "text/plain; charset=utf-8", w.Header().Get("Content-Type"))
	require.Equal(t, "Contact: mailto:support@migraine.club\n"+
		"Expires: 2027-06-23T00:00:00Z\n"+
		"Preferred-Languages: en, de, uk\n"+
		"Canonical: https://www.migraine.club/.well-known/security.txt\n"+
		"Policy: https://github.com/denysovkos/migraine.club/blob/main/SECURITY.md\n", w.Body.String())

	require.NotContains(t, get("").Body.String(), "Canonical")
}
