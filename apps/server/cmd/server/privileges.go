package main

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"syscall"
)

// dropPrivileges makes a process that started as root continue as the
// unprivileged user in RUN_AS_UID (set in the Dockerfile). The container has
// to start as root because Render's persistent disk belongs to root: the
// folders the server writes to are handed to that user first. Without RUN_AS_UID,
// or when not started as root (Render's Node runtime, local development),
// nothing changes.
func dropPrivileges(runAs string, dirs ...string) error {
	if runAs == "" || os.Geteuid() != 0 {
		return nil
	}
	id, err := strconv.Atoi(runAs)
	if err != nil || id <= 0 {
		return fmt.Errorf("RUN_AS_UID: expected a user id above 0, got %q", runAs)
	}
	for _, dir := range dirs {
		if dir == "" {
			continue
		}
		if err := handOver(dir, id); err != nil {
			return fmt.Errorf("handing %s to user %d: %w", dir, id, err)
		}
	}
	// Groups first: once the user has changed, this is no longer allowed.
	if err := syscall.Setgroups([]int{}); err != nil {
		return fmt.Errorf("dropping groups: %w", err)
	}
	if err := syscall.Setgid(id); err != nil {
		return fmt.Errorf("setgid: %w", err)
	}
	if err := syscall.Setuid(id); err != nil {
		return fmt.Errorf("setuid: %w", err)
	}
	return nil
}

// handOver creates dir if needed and gives it and what is in it to id.
// Symlinks are changed themselves, never what they point to.
func handOver(dir string, id int) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	return filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			// A disk's own lost+found may be unreadable even to root.
			if d != nil && d.Name() == "lost+found" {
				return fs.SkipDir
			}
			return err
		}
		return os.Lchown(path, id, id)
	})
}
