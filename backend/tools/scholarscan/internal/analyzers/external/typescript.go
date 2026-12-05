package external

import (
	"fmt"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
)

// TscTool wraps `tsc --noEmit` for the frontend, reported as build-blocking findings.
//
// Type errors are compiler findings, not ours: they are mapped to a single L1 rule so the
// gate can treat them as critical without pretending scholarscan understands TypeScript
// types.
func TscTool() Tool {
	return Tool{
		Name:    "tsc",
		Command: "pnpm",
		Args: func(Mode) []string {
			return []string{"-C", "web", "exec", "tsc", "--noEmit"}
		},
		Parse: parseTsc,
	}
}

// parseTsc converts TypeScript diagnostic lines into findings.
//
// The format is `file(line,col): error TS1234: message`.
func parseTsc(out []byte) ([]findings.Finding, error) {
	var result []findings.Finding
	for _, line := range strings.Split(string(out), "\n") {
		line = strings.TrimSpace(line)
		if !strings.Contains(line, ": error TS") {
			continue
		}
		file, rest, ok := strings.Cut(line, "(")
		if !ok {
			continue
		}
		position, message, ok := strings.Cut(rest, "): ")
		if !ok {
			continue
		}
		lineNo := 1
		if comma := strings.Index(position, ","); comma > 0 {
			if parsed, err := atoi(position[:comma]); err == nil {
				lineNo = parsed
			}
		}
		finding := findings.Finding{
			RuleID:     "SCH-L1-TS",
			Title:      "TypeScript error",
			Severity:   findings.Critical,
			Type:       findings.TypeBug,
			Confidence: findings.High,
			Layer:      findings.LayerL1,
			File:       file,
			StartLine:  lineNo,
			Message:    message,
			Source:     "tsc",
		}
		finding.ComputeFingerprint()
		result = append(result, finding)
	}
	return result, nil
}

// atoi parses a small non-negative integer.
func atoi(s string) (int, error) {
	if s == "" {
		return 0, fmt.Errorf("empty")
	}
	value := 0
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return 0, fmt.Errorf("not a number")
		}
		value = value*10 + int(s[i]-'0')
	}
	return value, nil
}
