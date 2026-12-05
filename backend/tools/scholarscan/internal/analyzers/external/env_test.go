package external

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// TestToolEnvOverridesTemp proves the child process actually receives the redirected temp
// directory, rather than keeping the parent's.
//
// This exists because the first fix looked correct but did nothing: Windows always sets
// TEMP, so an "only if unset" rule never applied, and duplicate-key ordering inside
// exec.Cmd.Env decided the outcome invisibly. Asserting on the child's own view is the
// only way to know which value won.
func TestToolEnvOverridesTemp(t *testing.T) {
	root, err := repositoryRootForTest()
	if err != nil {
		t.Fatalf("root: %v", err)
	}

	runner := Runner{Root: root}
	env := runner.toolEnv()

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, "cmd.exe", "/c", "echo", "%TEMP%")
	cmd.Dir = root
	cmd.Env = env
	out, runErr := cmd.CombinedOutput()
	if runErr != nil {
		t.Fatalf("probe failed: %v (%s)", runErr, out)
	}

	got := strings.TrimSpace(string(out))
	want := filepath.Join(root, ".cache", "tmp")
	if !strings.EqualFold(got, want) {
		t.Fatalf("child TEMP = %q, want %q", got, want)
	}

	// The redirected directory must exist and be writable by a child.
	probe := filepath.Join(want, "probe.txt")
	if err := os.WriteFile(probe, []byte("ok"), 0o600); err != nil {
		t.Fatalf("redirected temp is not writable: %v", err)
	}
	_ = os.Remove(probe)
}
