package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
)

// runGit executes a git command in the repo root and returns stdout.
//
// Kept separate from the scan logic so the diff mode is testable and the failure mode
// is one clear error ("not a git repo", "unknown ref") rather than a confusing partial
// report.
func runGit(ctx context.Context, root string, args ...string) (string, error) {
	cmd := exec.CommandContext(ctx, "git", args...)
	cmd.Dir = root
	out, err := cmd.Output()
	if err != nil {
		exitErr := &exec.ExitError{}
		if errors.As(err, &exitErr) {
			return "", fmt.Errorf("scholarscan: git %v: %s", args, string(exitErr.Stderr))
		}
		return "", fmt.Errorf("scholarscan: git %v: %w", args, err)
	}
	return string(out), nil
}

// jsonUnmarshal decodes a saved report.
func jsonUnmarshal(raw []byte, target any) error {
	return json.Unmarshal(raw, target)
}
