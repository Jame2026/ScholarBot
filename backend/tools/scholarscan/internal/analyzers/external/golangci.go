package external

import (
	"bytes"
	"encoding/json"
	"fmt"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
)

// GolangciTool wraps golangci-lint's JSON output.
//
// golangci-lint is the primary L1 analyzer for Go: it bundles govet, staticcheck,
// errcheck, gocyclo and more, so wrapping it buys a large amount of generic analysis
// for one subprocess.
//
// Only the JSON sink is pointed at stdout. The text report is left at its default
// (stderr), because sending both to stdout interleaves the human summary with the JSON
// document and makes the report unparseable.
//
// --allow-parallel-runners matters in practice: a developer commonly has golangci-lint
// running from an editor or a pre-commit hook at the same time as this scan, and by
// default the tool refuses to start and reports "parallel golangci-lint is running" —
// which the scanner would have to surface as a failed analyzer rather than a clean run.
func GolangciTool() Tool {
	return Tool{
		Name:    "golangci-lint",
		Command: "golangci-lint",
		Dir:     "backend",
		Args: func(Mode) []string {
			return []string{
				"run",
				"--output.json.path=stdout",
				"--show-stats=false",
				"--allow-parallel-runners",
				"./...",
			}
		},
		Parse: parseGolangci,
	}
}

// golangciReport mirrors the JSON envelope golangci-lint emits.
type golangciReport struct {
	Issues []struct {
		FromLinter string `json:"FromLinter"`
		Text       string `json:"Text"`
		Severity   string `json:"Severity"`
		Pos        struct {
			Filename string `json:"Filename"`
			Line     int    `json:"Line"`
			Column   int    `json:"Column"`
		} `json:"Pos"`
	} `json:"Issues"`
}

// parseGolangci converts golangci-lint JSON into findings.
//
// The tool prints a human summary ("0 issues.") after its JSON document, so the stream
// is read with a Decoder, which stops at the end of the first complete value, rather
// than json.Unmarshal, which rejects trailing data. Getting this wrong silently reports
// every clean-looking run as zero findings.
func parseGolangci(out []byte) ([]findings.Finding, error) {
	trimmed := trimToJSONStart(out)
	if len(trimmed) == 0 {
		return nil, nil
	}
	var report golangciReport
	decoder := json.NewDecoder(bytes.NewReader(trimmed))
	if err := decoder.Decode(&report); err != nil {
		return nil, fmt.Errorf("external: parse golangci-lint output: %w", err)
	}

	out2 := make([]findings.Finding, 0, len(report.Issues))
	for _, issue := range report.Issues {
		finding := findings.Finding{
			// Wrapped linters keep a stable, prefixed id so a baseline can distinguish
			// "staticcheck SA1000" from one of our own rules.
			RuleID:     "SCH-L1-GO-" + normalizeRulePart(issue.FromLinter),
			Title:      issue.FromLinter,
			Severity:   mapGolangciSeverity(issue.Severity),
			Type:       findings.TypeCodeSmell,
			Confidence: findings.High,
			Layer:      findings.LayerL1,
			File:       issue.Pos.Filename,
			StartLine:  issue.Pos.Line,
			StartCol:   issue.Pos.Column,
			Message:    issue.Text,
			Snippet:    issue.Text,
			Source:     "golangci-lint",
		}
		finding.ComputeFingerprint()
		out2 = append(out2, finding)
	}
	return out2, nil
}

// mapGolangciSeverity maps a linter severity onto our scale. golangci-lint rarely
// sets one, so the default is major: a reported lint issue is worth fixing.
func mapGolangciSeverity(severity string) findings.Severity {
	switch severity {
	case "error":
		return findings.Major
	case "warning":
		return findings.Major
	case "info":
		return findings.Minor
	default:
		return findings.Major
	}
}

// normalizeRulePart makes a linter name safe to embed in a rule id.
func normalizeRulePart(name string) string {
	out := make([]byte, 0, len(name))
	for i := 0; i < len(name); i++ {
		ch := name[i]
		if ch >= 'a' && ch <= 'z' {
			out = append(out, ch-32)
			continue
		}
		if (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '-' {
			out = append(out, ch)
		}
	}
	return string(out)
}

// trimToJSONStart skips any leading log lines a tool prints before its JSON document.
//
// Both document roots are accepted: golangci-lint emits an object, while gitleaks emits a
// top-level array. Trimming to the first '{' would silently cut the '[' off a gitleaks
// report and turn a detected secret into a parse error — which the runner then reported as
// "no findings".
func trimToJSONStart(out []byte) []byte {
	for i := 0; i < len(out); i++ {
		if out[i] == '{' || out[i] == '[' {
			return out[i:]
		}
	}
	return nil
}
