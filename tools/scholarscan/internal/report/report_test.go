package report

import (
	"strings"
	"testing"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/policy"
)

// TestFailures_DistinguishesSkippedFromFailed is the regression test for the worst failure
// mode a quality gate can have: an analyzer that ran and errored being counted as "no
// findings", which turns a broken scan into a green light.
//
// A *skipped* tool (not installed) is different — that is a coverage gap the report states
// openly, and it must not be treated as an error.
func TestFailures_DistinguishesSkippedFromFailed(t *testing.T) {
	t.Parallel()

	statuses := []AnalyzerStatus{
		{Name: "gorules", Ran: true, Findings: 3},
		{Name: "golangci-lint", Ran: true, Reason: "context loading failed: no go files to analyze"},
		{Name: "tsc", Ran: false, Skipped: true, Reason: "pnpm is not installed"},
		{Name: "gitleaks", Ran: true, Findings: 0},
	}

	failures := Failures(statuses)
	if len(failures) != 1 {
		t.Fatalf("Failures() = %d, want exactly 1", len(failures))
	}
	if failures[0].Name != "golangci-lint" {
		t.Fatalf("expected golangci-lint to be the failure, got %q", failures[0].Name)
	}
}

// TestTerminalReport_WarnsOnFailedAnalyzer locks in that the human report never claims a
// clean pass while an analyzer is broken.
func TestTerminalReport_WarnsOnFailedAnalyzer(t *testing.T) {
	t.Parallel()

	summary := Summary{
		Mode:         "full",
		FilesScanned: 10,
		Gate:         policy.Decision{Passed: true},
		Analyzers: []AnalyzerStatus{
			{Name: "golangci-lint", Ran: true, Reason: "boom\nsecond line"},
		},
	}

	var builder strings.Builder
	if err := WriteTerminal(&builder, summary, nil); err != nil {
		t.Fatalf("WriteTerminal() error = %v", err)
	}
	out := builder.String()

	if !strings.Contains(out, "INCOMPLETE") {
		t.Fatalf("report must warn that the result is incomplete:\n%s", out)
	}
	if !strings.Contains(out, "golangci-lint") {
		t.Fatalf("report must name the failed analyzer:\n%s", out)
	}
	if strings.Contains(out, "second line") {
		t.Fatal("report should show only the first line of an analyzer error")
	}
}

// TestTerminalReport_CleanRunHasNoWarning keeps the warning meaningful.
func TestTerminalReport_CleanRunHasNoWarning(t *testing.T) {
	t.Parallel()

	summary := Summary{
		Mode: "full",
		Gate: policy.Decision{Passed: true},
		Analyzers: []AnalyzerStatus{
			{Name: "gorules", Ran: true, Findings: 0},
			{Name: "tsc", Ran: false, Skipped: true, Reason: "pnpm is not installed"},
		},
	}
	var builder strings.Builder
	if err := WriteTerminal(&builder, summary, nil); err != nil {
		t.Fatalf("WriteTerminal() error = %v", err)
	}
	if strings.Contains(builder.String(), "INCOMPLETE") {
		t.Fatal("a clean run with a skipped tool must not warn about incomplete results")
	}
}

// TestWriteMarkdown_ShowsGateStatus locks in the PR-comment contract.
func TestWriteMarkdown_ShowsGateStatus(t *testing.T) {
	t.Parallel()

	summary := Summary{
		Mode:   "diff vs origin/main",
		Counts: findings.Counts{Blocker: 1, Total: 1},
		Gate:   policy.Decision{Passed: false, Reason: "1 new blocker finding(s) on changed code"},
	}
	list := []findings.Finding{{
		RuleID: "SCH-PAY-003", Severity: findings.Blocker, File: "a.go", StartLine: 4,
		Message: "payment activated without amount verification",
	}}

	var builder strings.Builder
	if err := WriteMarkdown(&builder, summary, list); err != nil {
		t.Fatalf("WriteMarkdown() error = %v", err)
	}
	out := builder.String()
	for _, want := range []string{"scholarscan", "❌ fail", "SCH-PAY-003", "a.go:4"} {
		if !strings.Contains(out, want) {
			t.Fatalf("markdown report missing %q:\n%s", want, out)
		}
	}
}
