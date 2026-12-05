// Package report renders findings for humans and machines.
//
// Four formats share one finding list: terminal for a developer, JSON for tooling,
// SARIF for code scanning, and Markdown for a PR comment (CODE_SCAN.md §12). Each
// reporter is a pure function of the findings and the gate decision, which is what
// makes the golden-output tests possible.
package report

import (
	"encoding/json"
	"fmt"
	"io"
	"sort"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/policy"
)

// Summary is the run metadata every report includes.
type Summary struct {
	Mode         string           `json:"mode"`
	Scope        string           `json:"scope,omitempty"`
	FilesScanned int              `json:"files_scanned"`
	ToolVersion  string           `json:"tool_version"`
	DurationMS   int64            `json:"duration_ms"`
	Gate         policy.Decision  `json:"gate"`
	Counts       findings.Counts  `json:"counts"`
	Suppressed   int              `json:"suppressed"`
	Baselined    int              `json:"baselined"`
	Analyzers    []AnalyzerStatus `json:"analyzers"`
}

// AnalyzerStatus records what one analyzer did, so a skipped tool is visible rather
// than silently absent.
type AnalyzerStatus struct {
	Name       string `json:"name"`
	Ran        bool   `json:"ran"`
	Skipped    bool   `json:"skipped,omitempty"`
	Reason     string `json:"reason,omitempty"`
	Findings   int    `json:"findings"`
	DurationMS int64  `json:"duration_ms"`
}

// Failed reports whether the analyzer ran and then errored. A skipped tool is not a
// failure (the binary simply is not installed); a tool that ran and errored is, because
// its findings are missing and the gate would otherwise pass on incomplete information.
func (a AnalyzerStatus) Failed() bool {
	return a.Ran && !a.Skipped && a.Reason != "" && a.Findings == 0
}

// Failures lists the analyzers that ran and failed.
func Failures(statuses []AnalyzerStatus) []AnalyzerStatus {
	var out []AnalyzerStatus
	for _, status := range statuses {
		if status.Failed() {
			out = append(out, status)
		}
	}
	return out
}

// Document is the JSON report payload.
type Document struct {
	Summary  Summary            `json:"summary"`
	Findings []findings.Finding `json:"findings"`
}

// WriteJSON renders the machine-readable report.
func WriteJSON(w io.Writer, summary Summary, list []findings.Finding) error {
	document := Document{Summary: summary, Findings: list}
	encoder := json.NewEncoder(w)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(document); err != nil {
		return fmt.Errorf("report: encode json: %w", err)
	}
	return nil
}

// WriteTerminal renders the human report grouped by file.
func WriteTerminal(w io.Writer, summary Summary, list []findings.Finding) error {
	var builder strings.Builder

	// Group by file, preserving the severity ordering within each file.
	byFile := map[string][]findings.Finding{}
	var files []string
	for _, finding := range list {
		if _, ok := byFile[finding.File]; !ok {
			files = append(files, finding.File)
		}
		byFile[finding.File] = append(byFile[finding.File], finding)
	}
	sort.Strings(files)

	for _, file := range files {
		entries := byFile[file]
		findings.Sort(entries)
		builder.WriteString("\n" + file + "\n")
		for _, finding := range entries {
			marker := "  "
			if finding.Suppressed {
				marker = "  (suppressed) "
			} else if finding.Baseline {
				marker = "  (baseline) "
			}
			fmt.Fprintf(&builder, "%s%s:%d:%d  %-8s %-11s %s\n",
				marker, finding.File, finding.StartLine, finding.StartCol,
				finding.Severity, finding.RuleID, finding.Message)
			if finding.Suggestion != "" && !finding.Suppressed {
				builder.WriteString("        fix: " + finding.Suggestion + "\n")
			}
		}
	}

	builder.WriteString("\n")
	fmt.Fprintf(&builder, "Files scanned: %d   Mode: %s   Duration: %dms\n",
		summary.FilesScanned, summary.Mode, summary.DurationMS)
	builder.WriteString("Findings: " + summary.Counts.String() + "\n")
	if summary.Suppressed > 0 {
		fmt.Fprintf(&builder, "Suppressed: %d   Baselined: %d\n", summary.Suppressed, summary.Baselined)
	}

	// Analyzer status: a skipped tool is a gap in coverage, so it is stated explicitly.
	if len(summary.Analyzers) > 0 {
		builder.WriteString("Analyzers:\n")
		for _, analyzer := range summary.Analyzers {
			state := "ran"
			if analyzer.Skipped {
				state = "skipped (" + analyzer.Reason + ")"
			} else if !analyzer.Ran {
				state = "did not run"
			}
			fmt.Fprintf(&builder, "  %-16s %-40s %d finding(s)\n", analyzer.Name, state, analyzer.Findings)
		}
	}

	builder.WriteString("\n")
	if summary.Gate.Passed {
		builder.WriteString("Quality gate: PASS\n")
	} else {
		builder.WriteString("Quality gate: FAIL — " + summary.Gate.Reason + "\n")
	}
	if failures := Failures(summary.Analyzers); len(failures) > 0 {
		// An analyzer that ran and errored leaves a hole in the coverage, so the gate result
		// above cannot be trusted. Saying so is the difference between a quality gate and a
		// rubber stamp.
		builder.WriteString("\nWARNING: " + itoa(len(failures)) + " analyzer(s) failed, so this result is INCOMPLETE:\n")
		for _, failure := range failures {
			builder.WriteString("  " + failure.Name + ": " + firstLine(failure.Reason) + "\n")
		}
		builder.WriteString("  Re-run with SCHOLARSCAN_DEBUG=1 for the exact argv and output.\n")
	}

	_, err := io.WriteString(w, builder.String())
	return err
}

// firstLine returns the first line of a multi-line message.
func firstLine(s string) string {
	if idx := strings.IndexByte(s, '\n'); idx >= 0 {
		return s[:idx]
	}
	return s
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

// WriteMarkdown renders a PR-comment summary.
func WriteMarkdown(w io.Writer, summary Summary, list []findings.Finding) error {
	var builder strings.Builder

	status := "✅ pass"
	if !summary.Gate.Passed {
		status = "❌ fail — " + summary.Gate.Reason
	}

	builder.WriteString("## scholarscan\n\n")
	builder.WriteString("**Gate:** " + status + "\n\n")
	builder.WriteString("| Severity | Count |\n|---|---|\n")
	rows := []struct {
		label string
		count int
	}{
		{"blocker", summary.Counts.Blocker},
		{"critical", summary.Counts.Critical},
		{"major", summary.Counts.Major},
		{"minor", summary.Counts.Minor},
		{"info", summary.Counts.Info},
	}
	for _, row := range rows {
		fmt.Fprintf(&builder, "| %s | %d |\n", row.label, row.count)
	}
	builder.WriteString("\n")
	fmt.Fprintf(&builder, "%d files scanned in %dms (%s mode).\n\n", summary.FilesScanned, summary.DurationMS, summary.Mode)

	// Inline detail is capped so a noisy run does not bury the PR.
	const maxInline = 20
	shown := 0
	builder.WriteString("### Findings on changed code\n\n")
	for _, finding := range list {
		if finding.Suppressed || finding.Baseline {
			continue
		}
		if shown >= maxInline {
			fmt.Fprintf(&builder, "\n_…and %d more. See the full report._\n", countRemaining(list, maxInline))
			break
		}
		fmt.Fprintf(&builder, "- **%s** `%s` — %s:%d — %s\n",
			finding.Severity, finding.RuleID, finding.File, finding.StartLine, finding.Message)
		shown++
	}
	if shown == 0 {
		builder.WriteString("_No new findings._\n")
	}
	builder.WriteString("\n")
	builder.WriteString("Run `scholarscan explain <RULE_ID>` for the rationale of any rule.\n")

	_, err := io.WriteString(w, builder.String())
	return err
}

// countRemaining counts gating findings beyond the inline cap.
func countRemaining(list []findings.Finding, inlineLimit int) int {
	total := 0
	for _, finding := range list {
		if finding.Suppressed || finding.Baseline {
			continue
		}
		total++
	}
	if total <= inlineLimit {
		return 0
	}
	return total - inlineLimit
}
