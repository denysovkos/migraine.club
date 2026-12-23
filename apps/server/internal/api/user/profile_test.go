package user_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
	"github.com/denysovkos/migraine.club/internal/auth"
)

func TestProfileGetCreatesTheRecord(t *testing.T) {
	e := newEnv(t)
	res := e.Do(apitest.Request{Path: "/api/user/profile", User: "user_new", Headers: map[string]string{"Accept-Language": "uk-UA,en;q=0.5"}})
	require.Equal(t, 200, res.Status)
	// The mock Clerk user is "E2E User".
	require.Regexp(t, `^\{"id":"user_new","displayName":"E2E User","preferredLanguage":"uk","themePreference":"light","isDoctor":false,"isDoctorVerified":false,"createdAt":"[^"]+Z","updatedAt":"[^"]+Z"\}$`, string(res.Body))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM "user" WHERE id = 'user_new'`))

	// An existing record is returned as is.
	e.Exec(`UPDATE "user" SET display_name = 'Kept', preferred_language = 'fr' WHERE id = 'user_new'`)
	res = e.Do(apitest.Request{Path: "/api/user/profile", User: "user_new"})
	require.Equal(t, "Kept", res.Map(t)["displayName"])
	require.Equal(t, "fr", res.Map(t)["preferredLanguage"])

	// A record with an empty name gets one.
	e.Exec(`UPDATE "user" SET display_name = '' WHERE id = 'user_new'`)
	res = e.Do(apitest.Request{Path: "/api/user/profile", User: "user_new"})
	require.Equal(t, "E2E User", res.Map(t)["displayName"])
}

func TestProfileUpdate(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/user/profile", User: "u2"}).Status)

	res := e.Do(apitest.Request{Method: "PUT", Path: "/api/user/profile", User: "u2",
		Body: map[string]any{"displayName": "  Migraine Warrior  ", "themePreference": "dark", "preferredLanguage": "fr"}})
	require.Equal(t, 200, res.Status)
	m := res.Map(t)
	require.Equal(t, "Migraine Warrior", m["displayName"])
	require.Equal(t, "dark", m["themePreference"])
	require.Equal(t, "fr", m["preferredLanguage"])

	// Nothing to change returns the profile unchanged.
	res = e.Do(apitest.Request{Method: "PUT", Path: "/api/user/profile", User: "u2", Body: map[string]any{}})
	require.Equal(t, 200, res.Status)
	require.Equal(t, "Migraine Warrior", res.Map(t)["displayName"])
}

func TestProfileUpdateValidation(t *testing.T) {
	e := newEnv(t)
	require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/user/profile", User: "u3"}).Status)

	res := e.Do(apitest.Request{Method: "PUT", Path: "/api/user/profile", User: "u3",
		Body: map[string]any{"themePreference": "system", "displayName": "x"}})
	require.Equal(t, 400, res.Status)
	require.Equal(t, `{"error":"Validation failed","details":{"displayName":["Display name must be at least 2 characters"],"themePreference":["Invalid option: expected one of \"light\"|\"dark\""]}}`, string(res.Body))

	// Passes zod (2+ chars) but is blank once trimmed.
	res = e.Do(apitest.Request{Method: "PUT", Path: "/api/user/profile", User: "u3", Body: map[string]any{"displayName": "   "}})
	require.Equal(t, 400, res.Status)
	require.Equal(t, `{"error":"Invalid display name"}`, string(res.Body))

	res = e.Do(apitest.Request{Method: "PUT", Path: "/api/user/profile", User: "u3", Raw: "nope"})
	require.Equal(t, 500, res.Status)
	require.Equal(t, `{"error":"Failed to update profile"}`, string(res.Body))
}

func TestProfileNotFoundAndIsolation(t *testing.T) {
	e := newEnv(t)
	res := e.Do(apitest.Request{Method: "PUT", Path: "/api/user/profile", User: "ghost", Body: map[string]any{"themePreference": "dark"}})
	require.Equal(t, 404, res.Status)
	require.Equal(t, `{"error":"Profile not found"}`, string(res.Body))

	require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/user/profile", User: "alice"}).Status)
	e.Do(apitest.Request{Method: "PUT", Path: "/api/user/profile", User: "alice", Body: map[string]any{"themePreference": "dark"}})
	res = e.Do(apitest.Request{Path: "/api/user/profile", User: "bob"})
	require.Equal(t, "light", res.Map(t)["themePreference"])
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/user/profile"}).Status)
}

// countingUsers counts the Clerk user lookups.
type countingUsers struct {
	auth.MockUsers
	gets int
}

func (c *countingUsers) Get(ctx context.Context, id string) (*auth.User, error) {
	c.gets++
	return c.MockUsers.Get(ctx, id)
}

// The Clerk user only feeds the name and language of a new record (or a
// name for a record without one), so a profile that exists needs no call
// to Clerk: it was one network round trip on every page load.
func TestProfileGetAsksClerkOnlyForWhatItCreates(t *testing.T) {
	e := newEnv(t)
	users := &countingUsers{}
	e.Deps.Users = users

	require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/user/profile", User: "user_c"}).Status)
	require.Equal(t, 1, users.gets, "a new record takes its name from Clerk")

	res := e.Do(apitest.Request{Path: "/api/user/profile", User: "user_c"})
	require.Equal(t, 200, res.Status)
	require.Equal(t, "E2E User", res.Map(t)["displayName"])
	require.Equal(t, 1, users.gets, "an existing record is returned without asking Clerk")

	e.Exec(`UPDATE "user" SET display_name = '' WHERE id = 'user_c'`)
	require.Equal(t, "E2E User", e.Do(apitest.Request{Path: "/api/user/profile", User: "user_c"}).Map(t)["displayName"])
	require.Equal(t, 2, users.gets, "a record without a name asks Clerk for one")
}

// taggedUsers is a Clerk whose user came through a tagged link.
type taggedUsers struct {
	auth.MockUsers
	source string
}

func (u *taggedUsers) Get(ctx context.Context, id string) (*auth.User, error) {
	user, err := u.MockUsers.Get(ctx, id)
	user.UnsafeMetadata = map[string]any{"signup": map[string]any{"source": u.source, "campaign": "launch"}}
	return user, err
}

func TestProfileKeepsTheSignupSourceOfTheFirstVisit(t *testing.T) {
	e := newEnv(t)
	users := &taggedUsers{source: "reddit"}
	e.Deps.Users = users
	get := func(user string) {
		t.Helper()
		require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/user/profile", User: user}).Status)
	}
	stored := func(user, where string) int {
		return e.Count(`SELECT count(*) FROM "user" WHERE id = '` + user + `' AND ` + where)
	}

	get("user_tagged")
	require.Equal(t, 1, stored("user_tagged", `signup_source = 'reddit' AND signup_medium IS NULL AND signup_campaign = 'launch'`))

	// Metadata the user changes later does not rewrite it, not even when the
	// record is touched again.
	users.source = "forum"
	e.Exec(`UPDATE "user" SET display_name = '' WHERE id = 'user_tagged'`)
	get("user_tagged")
	require.Equal(t, 1, stored("user_tagged", `signup_source = 'reddit'`))

	users.source = "jane@example.com"
	get("user_bad_tag")
	require.Equal(t, 1, stored("user_bad_tag", `signup_source IS NULL AND signup_campaign IS NULL`))
}
