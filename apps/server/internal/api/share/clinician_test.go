package share

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/denysovkos/migraine.club/internal/apitest"
)

// clinicianEnv: u1 and u2 are patients, doc is a verified doctor (approved
// as "Dr. Ada Weiss"), doc2 another verified doctor and pending a doctor
// whose verification is not through.
func clinicianEnv(t *testing.T) *apitest.Env {
	e := newEnv(t)
	e.Exec(`INSERT INTO "user" (id, is_doctor, is_doctor_verified, role) VALUES
		('doc', true, true, 'doctor_verified'), ('doc2', true, true, 'doctor_verified'),
		('pending', true, false, 'doctor_pending')`)
	e.Exec(`INSERT INTO doctor_verification_application (user_id, status, full_name, country, specialty, verification_method, reviewed_at)
		VALUES ('doc', 'rejected', 'Old Name', 'DE', 'neurologist', 'license_number', '2026-01-01'),
		       ('doc', 'approved', 'Dr. Ada Weiss', 'DE', 'neurologist', 'license_number', '2026-02-01')`)
	for _, u := range []string{"u1", "u2"} {
		e.Exec(`INSERT INTO user_consent (user_id, consent_type, version) VALUES
			($1, 'health_data', '1'), ($1, 'terms', '1'), ($1, 'privacy', '1')`, u)
	}
	e.Exec(`INSERT INTO doctor_share_link (id, user_id, token_hash, patient_display_name, label, expires_at, is_revoked) VALUES
		('aaaaaaaa-0000-4000-8000-000000000001', 'u1', encode(sha256('token-u1-active-00000000'), 'hex'), 'Pat', 'Neuro visit', '2026-03-25', false),
		('aaaaaaaa-0000-4000-8000-000000000002', 'u1', encode(sha256('token-u1-expired-0000000'), 'hex'), NULL, NULL, '2026-03-17', false),
		('aaaaaaaa-0000-4000-8000-000000000003', 'u2', encode(sha256('token-u2-active-00000000'), 'hex'), 'Sam', NULL, '2026-03-25', false),
		('aaaaaaaa-0000-4000-8000-000000000004', 'doc', encode(sha256('token-doc-own-0000000000'), 'hex'), 'Me', NULL, '2026-03-25', false)`)
	e.Exec(`INSERT INTO episode (user_id, start_time, intensity, pain_location, pain_type, triggers) VALUES
		('u1', '2026-03-17 08:00', 3, 'LEFT', 'PRESSURE', '["stress"]'),
		('u2', '2026-03-16 08:00', 2, 'LEFT', 'PRESSURE', '[]'), ('u2', '2026-03-15 08:00', 2, 'LEFT', 'PRESSURE', '[]')`)
	return e
}

func claim(e *apitest.Env, user, token string) apitest.Response {
	return e.Do(apitest.Request{Method: "POST", Path: "/api/share/" + token + "/claim", User: user})
}

func TestClinicianMe(t *testing.T) {
	e := clinicianEnv(t)
	require.Equal(t, 401, e.Do(apitest.Request{Path: "/api/clinician/me"}).Status)
	require.Equal(t, `{"verified":true}`, string(e.Do(apitest.Request{Path: "/api/clinician/me", User: "doc"}).Body))
	require.Equal(t, `{"verified":false}`, string(e.Do(apitest.Request{Path: "/api/clinician/me", User: "pending"}).Body))
	require.Equal(t, `{"verified":false}`, string(e.Do(apitest.Request{Path: "/api/clinician/me", User: "u1"}).Body))
	require.Equal(t, `{"verified":false}`, string(e.Do(apitest.Request{Path: "/api/clinician/me", User: "nobody"}).Body))
}

func TestClaim(t *testing.T) {
	e := clinicianEnv(t)

	require.Equal(t, 401, claim(e, "", "token-u1-active-00000000").Status)
	res := claim(e, "pending", "token-u1-active-00000000")
	require.Equal(t, 403, res.Status, "an unverified doctor")
	require.Equal(t, "NOT_VERIFIED_CLINICIAN", res.Map(t)["code"])
	require.Equal(t, 403, claim(e, "u2", "token-u1-active-00000000").Status, "a patient")
	require.Equal(t, 400, claim(e, "doc", "short").Status)
	require.Equal(t, 404, claim(e, "doc", "token-unknown-0000000000").Status)
	res = claim(e, "doc", "token-u1-expired-0000000")
	require.Equal(t, 403, res.Status)
	require.Equal(t, "EXPIRED", res.Map(t)["code"])
	res = claim(e, "doc", "token-doc-own-0000000000")
	require.Equal(t, 400, res.Status)
	require.Equal(t, "OWN_LINK", res.Map(t)["code"])
	require.Equal(t, 0, e.Count(`SELECT count(*) FROM doctor_share_link WHERE claimed_by_clinician_id IS NOT NULL`))

	res = claim(e, "doc", "token-u1-active-00000000")
	require.Equal(t, 200, res.Status)
	require.Equal(t, `{"id":"aaaaaaaa-0000-4000-8000-000000000001"}`, string(res.Body))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM doctor_share_link
		WHERE claimed_by_clinician_id = 'doc' AND claimed_at = '2026-03-18 10:00'`))
	require.Equal(t, 200, claim(e, "doc", "token-u1-active-00000000").Status, "claiming again is a no-op")

	res = claim(e, "doc2", "token-u1-active-00000000")
	require.Equal(t, 409, res.Status, "the first doctor keeps the link")
	require.Equal(t, "ALREADY_CLAIMED", res.Map(t)["code"])
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM doctor_share_link WHERE claimed_by_clinician_id = 'doc'`))

	// The patient sees who added the link, by their verified name.
	list := e.Do(apitest.Request{Path: "/api/share", User: "u1"}).JSON(t).([]any)
	byID := map[string]map[string]any{}
	for _, l := range list {
		m := l.(map[string]any)
		byID[m["id"].(string)] = m
	}
	require.Equal(t, "Dr. Ada Weiss", byID["aaaaaaaa-0000-4000-8000-000000000001"]["clinicianName"])
	require.Equal(t, "2026-03-18T10:00:00.000Z", byID["aaaaaaaa-0000-4000-8000-000000000001"]["claimedAt"])
	require.Equal(t, "", byID["aaaaaaaa-0000-4000-8000-000000000002"]["clinicianName"])
	require.Nil(t, byID["aaaaaaaa-0000-4000-8000-000000000002"]["claimedAt"])

	// A revoked link can no longer be claimed.
	e.Exec(`UPDATE doctor_share_link SET is_revoked = true WHERE token_hash = encode(sha256('token-u2-active-00000000'), 'hex')`)
	res = claim(e, "doc", "token-u2-active-00000000")
	require.Equal(t, "REVOKED", res.Map(t)["code"])
}

func TestClinicianPatients(t *testing.T) {
	e := clinicianEnv(t)
	for _, p := range []string{"/api/clinician/patients", "/api/clinician/patients/aaaaaaaa-0000-4000-8000-000000000001"} {
		require.Equal(t, 401, e.Do(apitest.Request{Path: p}).Status, p)
		require.Equal(t, 403, e.Do(apitest.Request{Path: p, User: "pending"}).Status, p)
		require.Equal(t, 403, e.Do(apitest.Request{Path: p, User: "u1"}).Status, p)
	}
	require.JSONEq(t, `[]`, string(e.Do(apitest.Request{Path: "/api/clinician/patients", User: "doc"}).Body))

	require.Equal(t, 200, claim(e, "doc", "token-u1-active-00000000").Status)
	require.Equal(t, 200, claim(e, "doc2", "token-u2-active-00000000").Status)

	res := e.Do(apitest.Request{Path: "/api/clinician/patients", User: "doc"})
	require.Equal(t, 200, res.Status)
	require.JSONEq(t, `[{"id":"aaaaaaaa-0000-4000-8000-000000000001","patientDisplayName":"Pat","label":"Neuro visit",
		"recipientName":null,"expiresAt":"2026-03-25T00:00:00.000Z","dateRange":{"start":null,"end":null},
		"claimedAt":"2026-03-18T10:00:00.000Z","lastAccessedAt":null,"status":"active"}]`, string(res.Body),
		"only this doctor's patients, and no health data or patient id in the list")

	res = e.Do(apitest.Request{Path: "/api/clinician/patients/aaaaaaaa-0000-4000-8000-000000000001", User: "doc"})
	require.Equal(t, 200, res.Status)
	m := res.Map(t)
	require.Equal(t, "Pat", m["patientDisplayName"])
	require.Len(t, m["episodes"], 1, "only that patient's episodes")
	require.Contains(t, m, "doctorGrade")
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM doctor_share_link
		WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001' AND access_count = 1`), "the patient sees the access")

	// Another doctor's patient, an unknown id and a malformed id all read as not found.
	for _, id := range []string{"aaaaaaaa-0000-4000-8000-000000000003", "aaaaaaaa-0000-4000-8000-0000000000ff", "1"} {
		res = e.Do(apitest.Request{Path: "/api/clinician/patients/" + id, User: "doc"})
		require.Equal(t, 404, res.Status, id)
		require.Equal(t, 404, e.Do(apitest.Request{Method: "DELETE", Path: "/api/clinician/patients/" + id, User: "doc"}).Status, id)
	}
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM doctor_share_link WHERE claimed_by_clinician_id = 'doc2'`))

	// Consent withdrawn pauses the patient; revoking or expiry ends access.
	e.Exec(`UPDATE user_consent SET withdrawn_at = now() WHERE user_id = 'u1' AND consent_type = 'health_data'`)
	require.Equal(t, "paused", e.Do(apitest.Request{Path: "/api/clinician/patients", User: "doc"}).JSON(t).([]any)[0].(map[string]any)["status"])
	res = e.Do(apitest.Request{Path: "/api/clinician/patients/aaaaaaaa-0000-4000-8000-000000000001", User: "doc"})
	require.Equal(t, 403, res.Status)
	require.Equal(t, "CONSENT_WITHDRAWN", res.Map(t)["code"])
	e.Exec(`UPDATE user_consent SET withdrawn_at = NULL WHERE user_id = 'u1'`)

	e.Exec(`UPDATE doctor_share_link SET is_revoked = true WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001'`)
	require.Equal(t, "revoked", e.Do(apitest.Request{Path: "/api/clinician/patients", User: "doc"}).JSON(t).([]any)[0].(map[string]any)["status"])
	res = e.Do(apitest.Request{Path: "/api/clinician/patients/aaaaaaaa-0000-4000-8000-000000000001", User: "doc"})
	require.Equal(t, "REVOKED", res.Map(t)["code"])

	e.Exec(`UPDATE doctor_share_link SET is_revoked = false, expires_at = '2026-03-18 09:00' WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001'`)
	require.Equal(t, "expired", e.Do(apitest.Request{Path: "/api/clinician/patients", User: "doc"}).JSON(t).([]any)[0].(map[string]any)["status"])

	// Removing takes it off the list; the link itself stays as it was.
	res = e.Do(apitest.Request{Method: "DELETE", Path: "/api/clinician/patients/aaaaaaaa-0000-4000-8000-000000000001", User: "doc"})
	require.Equal(t, `{"success":true}`, string(res.Body))
	require.JSONEq(t, `[]`, string(e.Do(apitest.Request{Path: "/api/clinician/patients", User: "doc"}).Body))
	require.Equal(t, 1, e.Count(`SELECT count(*) FROM doctor_share_link
		WHERE id = 'aaaaaaaa-0000-4000-8000-000000000001' AND claimed_by_clinician_id IS NULL AND claimed_at IS NULL AND NOT is_revoked`))
}

func TestEveryOpeningIsInThePatientsAccessLog(t *testing.T) {
	e := clinicianEnv(t)
	logged := func(user, event string, actor any) int {
		return e.Count(`SELECT count(*) FROM health_access_log WHERE user_id = $1 AND event = $2 AND actor_id IS NOT DISTINCT FROM $3
			AND share_link_id = 'aaaaaaaa-0000-4000-8000-000000000001'`, user, event, actor)
	}
	require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/share/token-u1-active-00000000"}).Status)
	require.Equal(t, 1, logged("u1", "share_opened", nil))
	require.Equal(t, 200, claim(e, "doc", "token-u1-active-00000000").Status)
	require.Equal(t, 200, claim(e, "doc", "token-u1-active-00000000").Status)
	require.Equal(t, 1, logged("u1", "clinician_added", "doc"), "adding twice is one event")
	require.Equal(t, 200, e.Do(apitest.Request{Path: "/api/clinician/patients/aaaaaaaa-0000-4000-8000-000000000001", User: "doc"}).Status)
	require.Equal(t, 1, logged("u1", "clinician_opened", "doc"))

	require.Equal(t, 403, e.Do(apitest.Request{Path: "/api/share/token-u1-expired-0000000"}).Status)
	require.Equal(t, 3, e.Count(`SELECT count(*) FROM health_access_log`), "a refused opening showed nothing")
}

func TestNothingIsShownWhenTheAccessCannotBeRecorded(t *testing.T) {
	e := clinicianEnv(t)
	e.Exec(`ALTER TABLE health_access_log RENAME TO health_access_log_gone`)
	res := e.Do(apitest.Request{Path: "/api/share/token-u1-active-00000000"})
	require.Equal(t, 500, res.Status)
	require.NotContains(t, string(res.Body), "Pat")
}
