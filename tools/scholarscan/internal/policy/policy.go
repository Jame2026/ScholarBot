// Package policy implements the quality gate, the baseline filter and suppression
// handling.
//
// The gate is deliberately conservative and readable (CODE_SCAN.md §10): it fails on
// new blockers and criticals, allows a small documented budget of majors, and never
// fails on advisory L3 findings. Keeping the policy in one small package is what lets
// a reviewer answer "why did this build go red" without reading the analyzers.
package policy

import (
	"encoding/json"
	"fmt"
	"os"
	"sort"
	"time"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
)

// GateConfig is the pass/fail policy.
type GateConfig struct {
	// FailOn lists the severities that fail the run outright.
	FailOn []findings.Severity `json:"fail_on"`
	// MaxNewMajor is the tolerated count of new major findings.
	MaxNewMajor int `json:"max_new_major"`
	// AdvisoryLayers never fail the gate by themselves.
	AdvisoryLayers []findings.Layer `json:"advisory_layers,omitempty"`
}

// DefaultGate is the policy in CODE_SCAN.md §10.
func DefaultGate() GateConfig {
	return GateConfig{
		FailOn:         []findings.Severity{findings.Blocker, findings.Critical},
		MaxNewMajor:    5,
		AdvisoryLayers: []findings.Layer{findings.LayerL3},
	}
}

// Decision is the gate's verdict.
type Decision struct {
	Passed bool   `json:"passed"`
	Reason string `json:"reason"`
	// Counts is the tally of gating (non-suppressed, non-baseline) findings.
	Counts findings.Counts `json:"counts"`
	// Failing lists the findings that caused a failure.
	Failing []findings.Finding `json:"-"`
}

// Evaluate decides whether the run passes.
func (g GateConfig) Evaluate(list []findings.Finding) Decision {
	advisory := make(map[findings.Layer]bool, len(g.AdvisoryLayers))
	for _, layer := range g.AdvisoryLayers {
		advisory[layer] = true
	}

	var gating []findings.Finding
	for _, finding := range list {
		if finding.Suppressed || finding.Baseline {
			continue
		}
		if advisory[finding.Layer] {
			continue
		}
		gating = append(gating, finding)
	}

	decision := Decision{Passed: true, Counts: findings.Count(gating)}
	failSet := make(map[findings.Severity]bool, len(g.FailOn))
	for _, severity := range g.FailOn {
		failSet[severity] = true
	}

	for _, finding := range gating {
		if failSet[finding.Severity] {
			decision.Failing = append(decision.Failing, finding)
		}
	}
	if len(decision.Failing) > 0 {
		worse := decision.Failing[0].Severity
		for _, finding := range decision.Failing {
			if finding.Severity.Rank() > worse.Rank() {
				worse = finding.Severity
			}
		}
		decision.Passed = false
		decision.Reason = fmt.Sprintf("%d new %s finding(s) on changed code", len(decision.Failing), worse)
		return decision
	}

	if decision.Counts.Major > g.MaxNewMajor {
		decision.Passed = false
		decision.Reason = fmt.Sprintf("%d new major findings exceeds the budget of %d",
			decision.Counts.Major, g.MaxNewMajor)
	}
	return decision
}

// baselineFile is the on-disk baseline format.
type baselineFile struct {
	Version int      `json:"version"`
	Created string   `json:"created"`
	RuleIDs []string `json:"rule_ids"`
}

// BaselineVersion is the schema version this tool writes.
const BaselineVersion = 1

// Baseline is the set of findings accepted as pre-existing debt.
type Baseline struct {
	// keys holds rule id + fingerprint pairs.
	keys map[string]bool
}

// NewBaseline builds an empty baseline.
func NewBaseline() *Baseline { return &Baseline{keys: map[string]bool{}} }

// LoadBaseline reads a baseline file. A missing file yields an empty baseline so a
// first run works without one.
func LoadBaseline(path string) (*Baseline, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return NewBaseline(), nil
		}
		return nil, fmt.Errorf("policy: read baseline: %w", err)
	}
	var file baselineFile
	if err := json.Unmarshal(raw, &file); err != nil {
		return nil, fmt.Errorf("policy: parse baseline: %w", err)
	}
	baseline := NewBaseline()
	for _, key := range file.RuleIDs {
		baseline.keys[key] = true
	}
	return baseline, nil
}

// Add records a finding as pre-existing.
func (b *Baseline) Add(finding findings.Finding) {
	if b.keys == nil {
		b.keys = map[string]bool{}
	}
	b.keys[baselineKey(finding)] = true
}

// Contains reports whether the finding is in the baseline.
func (b *Baseline) Contains(finding findings.Finding) bool {
	if b == nil || b.keys == nil {
		return false
	}
	return b.keys[baselineKey(finding)]
}

// Len is the number of accepted findings.
func (b *Baseline) Len() int {
	if b == nil {
		return 0
	}
	return len(b.keys)
}

// Save writes the baseline to disk.
func (b *Baseline) Save(path string) error {
	keys := make([]string, 0, len(b.keys))
	for key := range b.keys {
		keys = append(keys, key)
	}
	sort.Strings(keys)

	file := baselineFile{
		Version: BaselineVersion,
		Created: time.Now().UTC().Format(time.RFC3339),
		RuleIDs: keys,
	}
	encoded, err := json.MarshalIndent(file, "", "  ")
	if err != nil {
		return fmt.Errorf("policy: encode baseline: %w", err)
	}
	if err := os.WriteFile(path, append(encoded, '\n'), 0o644); err != nil {
		return fmt.Errorf("policy: write baseline: %w", err)
	}
	return nil
}

// baselineKey is rule id plus fingerprint: a rule renamed or a finding moved keeps its
// identity, but a genuinely new finding at the same place does not.
func baselineKey(finding findings.Finding) string {
	return finding.RuleID + ":" + finding.Fingerprint
}

// ApplyBaseline marks findings that were already accepted. It mutates in place and
// returns how many were marked.
func ApplyBaseline(list []findings.Finding, baseline *Baseline) int {
	if baseline == nil {
		return 0
	}
	marked := 0
	for i := range list {
		if baseline.Contains(list[i]) {
			list[i].Baseline = true
			marked++
		}
	}
	return marked
}

// CreateBaseline snapshots the current findings.
func CreateBaseline(list []findings.Finding) *Baseline {
	baseline := NewBaseline()
	for _, finding := range list {
		if finding.Suppressed {
			continue
		}
		baseline.Add(finding)
	}
	return baseline
}
