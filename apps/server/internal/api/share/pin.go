package share

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"math/big"
	"net/http"

	"github.com/denysovkos/migraine.club/internal/db/q"
	"github.com/denysovkos/migraine.club/internal/jsontime"
)

// pinHeader carries the PIN, which must not end up in an address or a log.
const pinHeader = "X-Share-Pin"

// maxPinAttempts wrong PINs in a row lock a link for good: with 6 digits, a
// guesser then has a 1 in 100,000 chance.
const maxPinAttempts = 10

// hashToken is what the database keeps of a token. The token is 32 random
// bytes, so a plain SHA-256 cannot be reversed by guessing.
func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// hashPin mixes in the token, which is not stored: without it, the short PIN
// cannot be guessed from the database either.
func hashPin(token, pin string) string { return hashToken(token + ":" + pin) }

func generatePin() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n), nil
}

// checkPin refuses a link that has a PIN until the right one is sent.
func (h handlers) checkPin(ctx context.Context, link q.DoctorShareLink, token, pin string) error {
	if link.PinHash == nil {
		return nil
	}
	if link.PinAttempts >= maxPinAttempts {
		return statusError{http.StatusForbidden, "Too many wrong PINs", "PIN_LOCKED"}
	}
	if pin == "" {
		return statusError{http.StatusForbidden, "This link needs a PIN", "PIN_REQUIRED"}
	}
	taken, err := h.d.Q.TakeSharePinAttempt(ctx, jsontime.New(h.d.Clock()), link.ID, maxPinAttempts)
	if err != nil {
		return err
	}
	if len(taken) == 0 {
		return statusError{http.StatusForbidden, "Too many wrong PINs", "PIN_LOCKED"}
	}
	if subtle.ConstantTimeCompare([]byte(hashPin(token, pin)), []byte(*link.PinHash)) != 1 {
		return statusError{http.StatusForbidden, "Wrong PIN", "PIN_WRONG"}
	}
	return h.d.Q.ResetSharePinAttempts(ctx, jsontime.New(h.d.Clock()), link.ID)
}
