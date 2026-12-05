// Package findings defines the common Finding model that every analyzer produces.
//
// The model is SARIF-compatible (CODE_SCAN.md §5) so the same findings can be
// reported to a terminal, a JSON file, a PR comment, or a code-scanning
// dashboard without re-mapping.
package findings

import (
	"crypto/sha256"
	"encoding/hex"
	"sort"
	"strings"
)

// Severity is the finding's urgency. The quality gate keys off it.
type Severity string

const (
	// Blocker must not merge: leaked secret, money as float, unverified webhook,
	// token in localStorage.
	Blocker Severity = "blocker"
	// Critical is a serious defect in architecture or safety.
	Critical Severity = "critical"
	// Major is a real bug or a broken convention with a plausible incident path.
	Major Severity = "major"
	// Minor is a code smell or a small inconsistency.
	Minor Severity = "minor"
	// Info is advisory only.
	Info Severity = "info"
)

// Rank orders severities for sorting and gate comparisons. Higher is worse.
func (s Severity) Rank() int {
	switch s {
	case Blocker:
		return 5
	case Critical:
		return 4
	case Major:
		return 3
	case Minor:
		return 2
	case Info:
		return 1
	default:
		return 0
	}
}

// Valid reports whether s is a known severity.
func (s Severity) Valid() bool { return s.Rank() > 0 }

// Type classifies what kind of problem the finding is.
type Type string

const (
	// TypeBug is a defect that produces wrong behaviour.
	TypeBug Type = "bug"
	// TypeVulnerability is an exploitable weakness.
	TypeVulnerability Type = "vulnerability"
	// TypeSecurityHotspot is risky code needing review.
	TypeSecurityHotspot Type = "security-hotspot"
	// TypeCodeSmell is maintainability debt.
	TypeCodeSmell Type = "code-smell"
	// TypeConvention is a documented rule violation.
	TypeConvention Type = "convention"
	// TypeTestGap is missing or weak test coverage of risky code.
	TypeTestGap Type = "test-gap"
)

// Confidence is how sure the analyzer is. L3 (LLM) findings are never High.
type Confidence string

const (
	// High means a deterministic rule matched real code.
	High Confidence = "high"
	// Medium means the rule matched but intent is inferred.
	Medium Confidence = "medium"
	// Low means the finding is a hypothesis.
	Low Confidence = "low"
)

// Layer records which analysis layer produced the finding.
type Layer string

const (
	// LayerL1 is a wrapped existing analyzer.
	LayerL1 Layer = "L1"
	// LayerL2 is a custom deterministic rule.
	LayerL2 Layer = "L2"
	// LayerL3 is LLM review.
	LayerL3 Layer = "L3"
)

// Finding is one reported problem.
type Finding struct {
	RuleID     string     `json:"rule_id"`
	Title      string     `json:"title"`
	Severity   Severity   `json:"severity"`
	Type       Type       `json:"type"`
	Confidence Confidence `json:"confidence"`
	Layer      Layer      `json:"layer"`

	File      string `json:"file"`
	StartLine int    `json:"start_line"`
	StartCol  int    `json:"start_col,omitempty"`
	EndLine   int    `json:"end_line,omitempty"`
	EndCol    int    `json:"end_col,omitempty"`

	Message    string `json:"message"`
	Why        string `json:"why,omitempty"`
	Suggestion string `json:"suggestion,omitempty"`
	Snippet    string `json:"snippet,omitempty"`

	Fingerprint string   `json:"fingerprint"`
	Symbol      string   `json:"symbol,omitempty"`
	Tags        []string `json:"tags,omitempty"`
	Source      string   `json:"source,omitempty"`

	// NeedsHumanConfirmation marks advisory L3 findings and anything the tool cannot
	// decide by itself.
	NeedsHumanConfirmation bool `json:"needs_human_confirmation,omitempty"`

	// Suppressed is set by the policy stage; suppressed findings are counted but do
	// not fail the gate.
	Suppressed bool `json:"suppressed,omitempty"`
	// SuppressReason records why a suppression applied.
	SuppressReason string `json:"suppress_reason,omitempty"`
	// Baseline marks a finding present before the current change, in diff mode.
	Baseline bool `json:"baseline,omitempty"`
}

// ComputeFingerprint fills in the stable fingerprint.
//
// The fingerprint deliberately excludes line numbers: it hashes the rule, the file,
// the normalized snippet and the enclosing symbol, so a finding survives edits that
// shift it down the file. That is what makes baselines and suppressions durable
// (CODE_SCAN.md §5).
func (f *Finding) ComputeFingerprint() {
	h := sha256.New()
	h.Write([]byte(f.RuleID))
	h.Write([]byte{0})
	h.Write([]byte(f.File))
	h.Write([]byte{0})
	h.Write([]byte(normalizeSnippet(f.Snippet)))
	h.Write([]byte{0})
	h.Write([]byte(f.Symbol))
	f.Fingerprint = hex.EncodeToString(h.Sum(nil))[:32]
}

// normalizeSnippet collapses whitespace so reformatting does not change the
// fingerprint.
func normalizeSnippet(snippet string) string {
	return strings.Join(strings.Fields(snippet), " ")
}

// Sort orders findings for stable output: worst first, then by file and line.
func Sort(list []Finding) {
	sort.SliceStable(list, func(i, j int) bool {
		a, b := list[i], list[j]
		if a.Severity.Rank() != b.Severity.Rank() {
			return a.Severity.Rank() > b.Severity.Rank()
		}
		if a.File != b.File {
			return a.File < b.File
		}
		if a.StartLine != b.StartLine {
			return a.StartLine < b.StartLine
		}
		return a.RuleID < b.RuleID
	})
}

// Counts tallies findings per severity.
type Counts struct {
	Blocker  int `json:"blocker"`
	Critical int `json:"critical"`
	Major    int `json:"major"`
	Minor    int `json:"minor"`
	Info     int `json:"info"`
	Total    int `json:"total"`
}

// Add increments the counter for one finding.
func (c *Counts) Add(severity Severity) {
	switch severity {
	case Blocker:
		c.Blocker++
	case Critical:
		c.Critical++
	case Major:
		c.Major++
	case Minor:
		c.Minor++
	case Info:
		c.Info++
	}
	c.Total++
}

// Count tallies a list of findings.
func Count(list []Finding) Counts {
	var counts Counts
	for _, finding := range list {
		counts.Add(finding.Severity)
	}
	return counts
}

// String renders the counts as "blockers a, critical b, major c, minor d, info e".
func (c Counts) String() string {
	return "blocker " + itoa(c.Blocker) +
		", critical " + itoa(c.Critical) +
		", major " + itoa(c.Major) +
		", minor " + itoa(c.Minor) +
		", info " + itoa(c.Info)
}

// itoa renders a non-negative int without importing strconv at every call site.
func itoa(v int) string {
	if v == 0 {
		return "0"
	}
	negative := v < 0
	if negative {
		v = -v
	}
	var buf [20]byte
	i := len(buf)
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	if negative {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}
