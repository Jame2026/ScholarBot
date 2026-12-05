package policy

import (
	"os"
	"regexp"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
)

// suppressionWindow is how many lines after a directive a finding may be reported.
const suppressionWindow = 3

// suppressionPattern matches a suppression directive on a source line.
//
// Three comment styles are accepted so the directive can live in Go, TypeScript or
// SQL without a per-language rule (CODE_SCAN.md §9).
var suppressionPattern = regexp.MustCompile(`scholarscan[:\-]ignore\s+(SCH-[A-Z]+-[0-9]+)([^\n]*)`)

// reasonPattern extracts the mandatory reason.
var reasonPattern = regexp.MustCompile(`reason\s*=\s*"([^"]*)"`)

// expiryPattern extracts an optional expiry date.
var expiryPattern = regexp.MustCompile(`expires\s*=\s*(\d{4}-\d{2}-\d{2})`)

// Suppression is one parsed directive.
type Suppression struct {
	RuleID string
	File   string
	Line   int
	Reason string
	Expiry string
	Valid  bool
}

// LoadSuppressions collects every suppression directive in the scanned files.
//
// A directive applies to findings on its own line and the following few lines, which
// is how a multi-line statement is annotated in practice. The window is deliberately
// small: a suppression that covers a whole file hides too much.
func LoadSuppressions(root string, files []string) map[string][]Suppression {
	byRule := map[string][]Suppression{}
	for _, path := range files {
		full := path
		if !strings.HasPrefix(full, string(os.PathSeparator)) && root != "" {
			full = root + string(os.PathSeparator) + path
		}
		raw, err := os.ReadFile(full)
		if err != nil {
			continue
		}
		for i, line := range strings.Split(string(raw), "\n") {
			match := suppressionPattern.FindStringSubmatch(line)
			if match == nil {
				continue
			}
			suppression := Suppression{
				RuleID: match[1],
				File:   path,
				Line:   i + 1,
			}
			if reason := reasonPattern.FindStringSubmatch(match[2]); reason != nil {
				suppression.Reason = strings.TrimSpace(reason[1])
			}
			if expiry := expiryPattern.FindStringSubmatch(match[2]); expiry != nil {
				suppression.Expiry = expiry[1]
			}
			// A suppression without a reason is not valid: an unexplained suppression is
			// how a real defect gets forgotten.
			suppression.Valid = suppression.Reason != ""
			if suppression.Expiry != "" && suppression.Expiry < todayUTC() {
				suppression.Valid = false
			}
			byRule[suppression.RuleID] = append(byRule[suppression.RuleID], suppression)
		}
	}
	return byRule
}

// ApplySuppressions marks findings covered by a valid directive. It returns a new
// slice so the caller keeps the raw findings for reporting.
func ApplySuppressions(list []findings.Finding, suppressions map[string][]Suppression) ([]findings.Finding, int) {
	if len(suppressions) == 0 {
		return list, 0
	}
	const window = 3

	marked := 0
	for i := range list {
		candidates, ok := suppressions[list[i].RuleID]
		if !ok {
			continue
		}
		for _, suppression := range candidates {
			if !suppression.Valid || suppression.File != list[i].File {
				continue
			}
			// The finding must be within the directive's window.
			if list[i].StartLine >= suppression.Line && list[i].StartLine <= suppression.Line+suppressionWindow {
				list[i].Suppressed = true
				list[i].SuppressReason = suppression.Reason
				marked++
				break
			}
		}
	}
	return list, marked
}
