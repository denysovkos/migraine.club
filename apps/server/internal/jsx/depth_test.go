package jsx

import (
	"bytes"
	"strings"
	"testing"
)

// The parser recurses, and a stack overflow ends the whole process.
func TestParseJSONDepth(t *testing.T) {
	nested := func(n int) []byte { return []byte(strings.Repeat("[", n) + strings.Repeat("]", n)) }
	if _, err := ParseJSON(nested(maxJSONDepth)); err != nil {
		t.Errorf("%d levels: %v", maxJSONDepth, err)
	}
	for name, text := range map[string][]byte{
		"one too many": nested(maxJSONDepth + 1),
		"arrays":       bytes.Repeat([]byte("["), 4<<20),
		"objects":      bytes.Repeat([]byte(`{"a":`), 800_000),
	} {
		if _, err := ParseJSON(text); err == nil {
			t.Errorf("%s: parsed", name)
		}
	}
	// Depth, not the number of values, is limited.
	if _, err := ParseJSON([]byte("[" + strings.Repeat("[],", 2000) + "{}]")); err != nil {
		t.Errorf("siblings: %v", err)
	}
}
