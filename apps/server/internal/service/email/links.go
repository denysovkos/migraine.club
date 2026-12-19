package email

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"net/url"
	"strings"
)

// Links signs and checks the token in the one-click unsubscribe link, so it
// works without signing in and cannot be made for another user.
type Links struct {
	Secret string
	// AppURL is the site's origin, e.g. https://migraine.club.
	AppURL string
}

var b64 = base64.RawURLEncoding

func (l Links) mac(userID string) []byte {
	h := hmac.New(sha256.New, []byte(l.Secret))
	h.Write([]byte("unsubscribe:v1:" + userID))
	return h.Sum(nil)[:18]
}

// Token is v1.<user id>.<signature>, base64url encoded.
func (l Links) Token(userID string) string {
	return "v1." + b64.EncodeToString([]byte(userID)) + "." + b64.EncodeToString(l.mac(userID))
}

// Verify returns the user a token was made for.
func (l Links) Verify(token string) (string, bool) {
	if l.Secret == "" {
		return "", false
	}
	parts := strings.Split(token, ".")
	if len(parts) != 3 || parts[0] != "v1" {
		return "", false
	}
	uid, err := b64.DecodeString(parts[1])
	if err != nil || len(uid) == 0 {
		return "", false
	}
	sig, err := b64.DecodeString(parts[2])
	if err != nil || !hmac.Equal(sig, l.mac(string(uid))) {
		return "", false
	}
	return string(uid), true
}

func (l Links) base() string { return strings.TrimRight(l.AppURL, "/") }

// UnsubscribeAPI is the RFC 8058 one-click address for List-Unsubscribe.
func (l Links) UnsubscribeAPI(userID string) string {
	return l.base() + "/api/email/unsubscribe?token=" + url.QueryEscape(l.Token(userID))
}

// UnsubscribePage is the page the link in the email opens.
func (l Links) UnsubscribePage(locale, userID string) string {
	return l.base() + localePrefix(locale) + "/unsubscribe?token=" + url.QueryEscape(l.Token(userID))
}

// Page is an app page in a locale.
func (l Links) Page(locale, path string) string { return l.base() + localePrefix(locale) + path }

// localePrefix matches the app's "as-needed" locale prefix: none for English.
func localePrefix(locale string) string {
	if locale == "" || locale == "en" {
		return ""
	}
	return "/" + locale
}
