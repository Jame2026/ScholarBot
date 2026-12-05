package external

import (
	"encoding/json"
	"fmt"
	"path/filepath"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
)

// GitleaksTool wraps the secret scanner.
//
// Secret scanning is the one L1 analyzer whose findings are blockers: a committed
// credential is an incident, not a code smell. It is also the gate that must run *before*
// any LLM review could see the code (CODE_SCAN.md §8.4).
//
// gitleaks needs `--report-path` to emit machine-readable output; without it, it prints
// only a human summary ("leaks found: 1") and exits 1. That distinction matters more than
// usual here: the first version of this wrapper read stdout, saw no JSON, and reported
// zero secrets on a repository where gitleaks had found one. A secret scanner that
// silently reports "clean" is worse than no secret scanner.
func GitleaksTool() Tool {
	return Tool{
		Name:         "gitleaks",
		Command:      "gitleaks",
		ReportFormat: "json",
		Args: func(mode Mode) []string {
			args := []string{"detect", "--no-banner", "--redact", "--report-format", "json", "--config", ".gitleaks.toml"}
			if mode == ModeDiff {
				// Diff mode limits history depth; the nightly full run covers full history.
				args = append(args, "--log-opts=--max-count=50")
			}
			return args
		},
		Parse: parseGitleaks,
	}
}

// gitleaksFinding mirrors one entry of gitleaks' JSON report. The secret value is redacted
// by the --redact flag and is never read here.
type gitleaksFinding struct {
	RuleID      string  `json:"RuleID"`
	Description string  `json:"Description"`
	File        string  `json:"File"`
	StartLine   int     `json:"StartLine"`
	EndLine     int     `json:"EndLine"`
	Match       string  `json:"Match"`
	Entropy     float64 `json:"Entropy"`
}

// parseGitleaks converts the report into findings.
func parseGitleaks(out []byte) ([]findings.Finding, error) {
	trimmed := trimToJSONStart(out)
	if len(trimmed) == 0 {
		return nil, nil
	}
	var report []gitleaksFinding
	if err := json.Unmarshal(trimmed, &report); err != nil {
		return nil, fmt.Errorf("external: parse gitleaks output: %w", err)
	}

	result := make([]findings.Finding, 0, len(report))
	for _, leak := range report {
		finding := findings.Finding{
			RuleID:     "SCH-L1-SECRET",
			Title:      "Committed secret: " + leak.RuleID,
			Severity:   findings.Blocker,
			Type:       findings.TypeVulnerability,
			Confidence: findings.High,
			Layer:      findings.LayerL1,
			File:       filepath.ToSlash(leak.File),
			StartLine:  leak.StartLine,
			EndLine:    leak.EndLine,
			// The description names the credential type; the value is redacted.
			Message:    "potential " + leak.RuleID + " committed in source; rotate it immediately",
			Why:        "CONVENTIONS.md §13: secrets only via environment or a secret manager; never commit them.",
			Suggestion: "Remove the value, rotate the credential, and add a redacted placeholder to .env.example.",
			Source:     "gitleaks",
		}
		// A snippet that contained the secret would defeat --redact, so it is omitted.
		finding.ComputeFingerprint()
		result = append(result, finding)
	}
	return result, nil
}
