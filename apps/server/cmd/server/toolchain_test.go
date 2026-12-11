package main

import (
	"os"
	"regexp"
	"testing"
)

// The Makefile pins GOTOOLCHAIN for builds that do not set it themselves
// (Render's native build). If the pin falls behind the go directive in
// go.work, the build stops with "go.work requires go >= X".
func TestMakefileToolchainMatchesGoWork(t *testing.T) {
	read := func(path string) string {
		b, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	work := regexp.MustCompile(`(?m)^go (\S+)$`).FindStringSubmatch(read("../../../../go.work"))
	pin := regexp.MustCompile(`(?m)^GOTOOLCHAIN \?= go(\S+)$`).FindStringSubmatch(read("../../Makefile"))
	if work == nil || pin == nil {
		t.Fatalf("could not find the go directive in go.work (%v) or the GOTOOLCHAIN pin in the Makefile (%v)", work, pin)
	}
	if work[1] != pin[1] {
		t.Fatalf("Makefile pins GOTOOLCHAIN=go%s but go.work requires go %s", pin[1], work[1])
	}
}
