package httpx

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
)

// TestJSONSyntaxMessageGolden compares against V8 (recorded by scripts/json-syntax-golden.mts, now in git history).
func TestJSONSyntaxMessageGolden(t *testing.T) {
	raw, err := os.ReadFile("testdata/json_syntax.json")
	require.NoError(t, err)
	var cases []struct{ Input, Message string }
	require.NoError(t, json.Unmarshal(raw, &cases))
	require.NotEmpty(t, cases)
	for _, c := range cases {
		require.Equal(t, c.Message, JSONSyntaxMessage(c.Input), "%q", c.Input)
	}
}

// A small body must not take a gigabyte of stack.
func TestJSONSyntaxMessageDepth(t *testing.T) {
	nested := func(n int) string { return strings.Repeat("[", n) + strings.Repeat("]", n) }
	if msg := JSONSyntaxMessage(nested(maxJSONDepth)); msg != "" {
		t.Errorf("%d levels: %s", maxJSONDepth, msg)
	}
	if msg := JSONSyntaxMessage("[" + strings.Repeat("[],", 2000) + "{}]"); msg != "" {
		t.Errorf("siblings: %s", msg)
	}
	for _, text := range []string{nested(maxJSONDepth + 1), strings.Repeat("[", 2<<20), strings.Repeat(`{"a":`, 400_000)} {
		if msg := JSONSyntaxMessage(text); !strings.HasPrefix(msg, "Too deeply nested value in JSON at position ") {
			t.Errorf("%d bytes: %q", len(text), msg)
		}
	}
}
