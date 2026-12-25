package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestDropPrivilegesLeavesTheUserAlone(t *testing.T) {
	before := os.Geteuid()
	require.NoError(t, dropPrivileges("", t.TempDir()), "without RUN_AS_UID")
	if before != 0 {
		require.NoError(t, dropPrivileges("65532", t.TempDir()), "not started as root")
	}
	require.Equal(t, before, os.Geteuid())
}

// The change of user cannot be undone, so it runs in a child process.
func TestDropPrivilegesAsRoot(t *testing.T) {
	if dir := os.Getenv("DROP_PRIVILEGES_DIR"); dir != "" {
		if err := dropPrivileges(os.Getenv("RUN_AS_UID"), "", dir); err != nil {
			fmt.Println("refused:", err)
			return
		}
		writeErr := os.WriteFile(filepath.Join(dir, "new.pdf"), []byte("x"), 0o600)
		_, readErr := os.ReadFile(filepath.Join(dir, "a", "old.pdf"))
		fmt.Printf("uid=%d gid=%d write=%v read=%v again=%v\n",
			os.Geteuid(), os.Getegid(), writeErr, readErr, syscall.Setuid(0) != nil)
		return
	}
	if os.Geteuid() != 0 {
		t.Skip("needs root; the Docker job in CI checks the image itself")
	}
	child := func(uid, dir string) string {
		cmd := exec.Command(os.Args[0], "-test.run=^TestDropPrivilegesAsRoot$")
		cmd.Env = append(os.Environ(), "DROP_PRIVILEGES_DIR="+dir, "RUN_AS_UID="+uid)
		out, err := cmd.CombinedOutput()
		require.NoError(t, err, string(out))
		return strings.SplitN(string(out), "\n", 2)[0]
	}

	parent, err := os.MkdirTemp("", "privileges")
	require.NoError(t, err)
	t.Cleanup(func() { _ = os.RemoveAll(parent) })
	require.NoError(t, os.Chmod(parent, 0o755))
	outside := filepath.Join(parent, "outside")
	require.NoError(t, os.WriteFile(outside, []byte("x"), 0o600))
	dir := filepath.Join(parent, "files")
	require.NoError(t, os.MkdirAll(filepath.Join(dir, "a"), 0o700))
	require.NoError(t, os.WriteFile(filepath.Join(dir, "a", "old.pdf"), []byte("x"), 0o600))
	require.NoError(t, os.Symlink(outside, filepath.Join(dir, "link")))

	require.Equal(t, "uid=65532 gid=65532 write=<nil> read=<nil> again=true", child("65532", dir))
	info, err := os.Stat(outside)
	require.NoError(t, err)
	require.Zero(t, info.Sys().(*syscall.Stat_t).Uid, "a symlink's target keeps its owner")

	for _, bad := range []string{"0", "-1", "nobody"} {
		require.Contains(t, child(bad, dir), "refused: RUN_AS_UID")
	}
}
