// Package external wraps the mature analyzers (golangci-lint, gosec, gitleaks,
// eslint, tsc) and maps their output into the common Finding model.
//
// Wrapping rather than reimplementing is the core design decision of scholarscan
// (CODE_SCAN.md §2): generic bugs belong to mature tools, and our rules belong to the
// custom analyzers. A missing tool is reported as a skipped analyzer, never as a
// failure — a developer without golangci-lint installed should still get the
// project-specific checks.
package external

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strings"
	"time"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
)

// Tool is a wrapped external analyzer.
type Tool struct {
	// Name is the tool's display name.
	Name string
	// Command is the executable to run.
	Command string
	// Args are the arguments for the given mode. When ReportFormat is set, the runner
	// appends --report-path pointing at a scratch file it then reads.
	Args func(mode Mode) []string
	// Parse converts the tool's machine-readable output into findings.
	Parse func(out []byte) ([]findings.Finding, error)
	// ReportFormat, when non-empty, means the tool writes its report to a file rather
	// than to stdout, and the runner must supply and read that path.
	ReportFormat string
	// SkipWhenUnavailable records that the tool is absent instead of failing.
	SkipWhenUnavailable bool
	// Dir is the repo-relative directory the tool runs in; reported paths are prefixed with it.
	Dir string
}

// Mode selects how much work the tool does.
type Mode string

const (
	// ModeDiff scans only changed code.
	ModeDiff Mode = "diff"
	// ModeFull scans everything.
	ModeFull Mode = "full"
)

// Result is the outcome of running one tool.
type Result struct {
	Tool       string             `json:"tool"`
	Ran        bool               `json:"ran"`
	Skipped    bool               `json:"skipped,omitempty"`
	SkipReason string             `json:"skip_reason,omitempty"`
	Error      string             `json:"error,omitempty"`
	Duration   time.Duration      `json:"duration_ms"`
	Findings   []findings.Finding `json:"-"`
}

// Runner executes external tools.
type Runner struct {
	// Root is the working directory.
	Root string
	// Timeout bounds each tool so one hung analyzer cannot stall the scan.
	Timeout time.Duration
}

// Run executes one tool and returns its findings.
//
// Output is captured from stdout rather than asking the tool to write to a path: the
// tools disagree on how to express "stdout" (`/dev/stdout` does not exist on Windows,
// `-` means different things), so letting them pick would make the scanner work on one
// platform and silently report zero findings on another.
func (r Runner) Run(ctx context.Context, tool Tool, mode Mode) Result {
	started := time.Now()
	result := Result{Tool: tool.Name}

	if _, err := exec.LookPath(tool.Command); err != nil {
		result.Skipped = true
		result.SkipReason = tool.Command + " is not installed"
		result.Duration = time.Since(started)
		return result
	}

	timeout := r.Timeout
	if timeout <= 0 {
		timeout = 3 * time.Minute
	}
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	args := tool.Args(mode)
	cmd := exec.CommandContext(runCtx, tool.Command, args...)
	cmd.Dir = filepath.Join(r.Root, filepath.FromSlash(tool.Dir))
	cmd.Env = r.toolEnv()

	// Some tools (gitleaks) only emit machine-readable output to a file. Letting the runner
	// own that file keeps the wrapper free of platform-specific paths such as /dev/stdout,
	// which do not exist on Windows.
	var reportPath string
	if tool.ReportFormat != "" {
		reportDir := filepath.Join(r.Root, ".cache", "reports")
		if err := os.MkdirAll(reportDir, 0o755); err == nil {
			reportPath = filepath.Join(reportDir, tool.Name+"."+tool.ReportFormat)
			_ = os.Remove(reportPath)
			cmd.Args = append(cmd.Args, "--report-path", reportPath)
		}
	}

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	runErr := cmd.Run()
	result.Ran = true
	result.Duration = time.Since(started)

	// Prefer the report file when the tool was asked to write one.
	payload := stdout.Bytes()
	if reportPath != "" {
		if raw, readErr := os.ReadFile(reportPath); readErr == nil {
			payload = raw
		}
	}

	parsed, parseErr := tool.Parse(payload)
	if parseErr != nil {
		result.Error = parseErr.Error()
		if runErr != nil {
			result.Error += "; command: " + errText(runErr, stderr.String())
		}
		return result
	}
	if runErr != nil && len(parsed) == 0 {
		// Non-zero exit with no findings means the tool itself failed, not that the code is
		// clean. Reporting that as zero findings would be a false green — and for a secret
		// scanner it is the difference between "no leaks" and "the scan did not run".
		result.Error = errText(runErr, stderr.String())
	}
	if debugEnabled() {
		debugRecord(tool.Name, cmd.Args, r.Root, runErr, string(payload), stderr.String())
	}
	if tool.Dir != "" {
		for i := range parsed {
			if parsed[i].File != "" {
				parsed[i].File = path.Join(tool.Dir, filepath.ToSlash(parsed[i].File))
			}
		}
	}
	result.Findings = parsed
	return result
}

// debugEnabled reports whether the operator asked for analyzer debug traces.
func debugEnabled() bool { return os.Getenv("SCHOLARSCAN_DEBUG") != "" }

// debugRecord appends one analyzer invocation to scholarscan-debug.log.
//
// A spawned analyzer that fails only when launched by the compiled binary (and not from a
// test) is otherwise nearly impossible to diagnose: the report shows one truncated line of
// stderr. Writing the argv, working directory and both streams makes the difference
// visible.
func debugRecord(name string, args []string, dir string, runErr error, stdout, stderr string) {
	tempDir := os.TempDir()
	writable := "yes"
	probe := filepath.Join(tempDir, "scholarscan-probe.tmp")
	if err := os.WriteFile(probe, []byte("ok"), 0o600); err != nil {
		writable = "NO: " + err.Error()
	} else {
		_ = os.Remove(probe)
	}

	entry := "=== " + name + " ===\n" +
		"dir: " + dir + "\n" +
		"argv: " + strings.Join(args, " ") + "\n" +
		"exit: " + errString(runErr) + "\n" +
		"tmpdir: " + tempDir + " (writable: " + writable + ")\n" +
		"gocache: " + os.Getenv("GOCACHE") + "\n" +
		"stdout bytes: " + itoa(len(stdout)) + "\n" +
		"stdout head: " + head(stdout, 300) + "\n" +
		"stderr bytes: " + itoa(len(stderr)) + "\n" +
		"stderr: " + head(stderr, 2000) + "\n\n"
	file, err := os.OpenFile("scholarscan-debug.log", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
	if err != nil {
		return
	}
	defer file.Close()
	_, _ = file.WriteString(entry)
}

// errString renders an error for the debug log.
func errString(err error) string {
	if err == nil {
		return "<nil>"
	}
	return err.Error()
}

// head truncates a string for logging.
func head(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// itoa renders a non-negative int.
func itoa(v int) string {
	if v == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	return string(buf[i:])
}

// errText renders a tool failure, preferring its stderr over the exit status.
func errText(runErr error, stderr string) string {
	message := strings.TrimSpace(stderr)
	if message != "" {
		return message
	}
	return runErr.Error()
}

// toolEnv builds the environment for a spawned analyzer.
//
// Two directories must be redirected, and both failures are silent or misleading rather
// than obvious:
//
//  1. **Temp.** golangci-lint shells out to `go`, and gitleaks shells out to `git`;
//     both write temporary files. In a sandbox or on a locked-down machine the system
//     temp directory is not writable, and the failure surfaces as "no go files to
//     analyze" (golangci) and "unable to create temp-file: Permission denied"
//     (gitleaks). Neither message mentions Temp, so it reads as "your repository has no
//     Go code" and "no secrets found" — a false green on the most important check.
//  2. **Caches.** `go` needs a writable build cache, and golangci-lint keeps its run lock
//     in its own cache directory.
//
// All of them are pinned inside the repository, created up front. An environment that
// already supplies them wins, so CI can point them at a warm cache.
func (r Runner) toolEnv() []string {
	env := os.Environ()

	// Temp is always redirected, never inherited. Windows always sets TEMP, so an
	// "only if unset" rule would never apply, and a sandboxed TEMP is exactly the case
	// that must be overridden. Analyzer scratch files belong in the project's own
	// ignored directory regardless.
	if tmpDir := filepath.Join(r.Root, ".cache", "tmp"); os.MkdirAll(tmpDir, 0o755) == nil {
		env = append(env,
			"TEMP="+tmpDir,
			"TMP="+tmpDir,
			"TMPDIR="+tmpDir,
		)
	}

	// Caches are only defaulted: a CI runner may deliberately supply a warm one.
	caches := []struct {
		envName string
		path    string
	}{
		{"GOCACHE", filepath.Join(r.Root, ".gocache")},
		{"GOLANGCI_LINT_CACHE", filepath.Join(r.Root, ".cache", "golangci-lint")},
	}
	for _, cache := range caches {
		if os.Getenv(cache.envName) != "" {
			continue
		}
		if os.MkdirAll(cache.path, 0o755) != nil {
			continue
		}
		env = append(env, cache.envName+"="+cache.path)
	}
	return env
}

// Available reports whether every named tool can be found on PATH.
func Available(names ...string) map[string]bool {
	out := make(map[string]bool, len(names))
	for _, name := range names {
		_, err := exec.LookPath(name)
		out[name] = err == nil
	}
	return out
}

// ensure json stays referenced by the parse helpers in the tool files.
var _ = json.Unmarshal
var _ = fmt.Sprintf
