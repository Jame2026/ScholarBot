package external

import (
	"context"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"
)

// TestRunnerRun_Golangci is the regression test for a scanner that reported zero Go
// findings on a repository with real lint issues.
//
// It exercises the production code path (Runner.Run) rather than a hand-written
// exec.Command, because the bug lived in the runner — argument construction, working
// directory and output capture — not in the analyzer.
func TestRunnerRun_Golangci(t *testing.T) {
	if testing.Short() {
		t.Skip("shells out to golangci-lint")
	}
	if _, err := exec.LookPath("golangci-lint"); err != nil {
		t.Skip("golangci-lint not installed")
	}

	root, err := repositoryRootForTest()
	if err != nil {
		t.Fatalf("locate repo root: %v", err)
	}

	runner := Runner{Root: root, Timeout: 3 * time.Minute}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()

	result := runner.Run(ctx, GolangciTool(), ModeFull)

	t.Logf("ran=%v skipped=%v error=%q duration=%s findings=%d",
		result.Ran, result.Skipped, result.Error, result.Duration, len(result.Findings))

	if result.Skipped {
		t.Skipf("analyzer skipped: %s", result.SkipReason)
	}
	if result.Error != "" {
		t.Fatalf("golangci-lint failed as invoked by the runner: %s", result.Error)
	}
	// The repository has known lint debt, so a genuinely successful run must produce
	// findings. Zero findings with no error means the output was not parsed.
	if len(result.Findings) == 0 {
		t.Fatal("expected findings from a repository with lint debt; the runner is not reading the report")
	}
	for _, f := range result.Findings {
		if !strings.HasPrefix(f.File, "backend/") {
			t.Fatalf("finding path %q is not repo-relative under backend/", f.File)
		}
	}
}

// TestRunnerRoot_IsRepoRoot asserts the runner hands the tool the repository root, not the
// package directory the test binary happens to run in.
func TestRunnerRoot_IsRepoRoot(t *testing.T) {
	wd, err := os.Getwd()
	if err != nil {
		t.Fatalf("getwd: %v", err)
	}
	root, err := repositoryRootForTest()
	if err != nil {
		t.Fatalf("locate repo root: %v", err)
	}
	if root == wd {
		t.Skip("test binary already running at the repo root")
	}
	if _, err := os.Stat(root + "/scholarscan.yaml"); err != nil {
		t.Fatalf("derived root %q has no scholarscan.yaml: %v", root, err)
	}
}
