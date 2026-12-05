// Package config loads and validates `scholarscan.yaml`.
//
// The configuration is checked at startup for the same reason the server config is:
// a scanner running with a silently wrong gate is worse than a scanner that refuses to
// start, because it produces a green result that means nothing.
package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/findings"
	"github.com/Jame2026/ScholarBot/tools/scholarscan/internal/policy"
)

// DefaultPath is the config file location relative to the repo root.
const DefaultPath = "scholarscan.yaml"

// Config is the resolved scanner configuration.
type Config struct {
	Version int `json:"version"`

	Scope ScopeConfig `json:"scope"`

	Analyzers AnalyzerConfig `json:"analyzers"`

	// SeverityOverrides raises or lowers a rule's severity for this repo, so a rule
	// that is advisory here but blocking elsewhere does not need a code change.
	SeverityOverrides map[string]findings.Severity `json:"severity_overrides"`

	Gate policy.GateConfig `json:"gate"`
}

// ScopeConfig controls what is scanned.
type ScopeConfig struct {
	Include []string `json:"include"`
	Exclude []string `json:"exclude"`
}

// AnalyzerConfig enables individual analyzers and their layers.
type AnalyzerConfig struct {
	// Layers selects which analysis layers run, e.g. ["L1","L2"].
	Layers   []string   `json:"layers"`
	Golangci ToolToggle `json:"golangci"`
	Gosec    ToolToggle `json:"gosec"`
	Gitleaks ToolToggle `json:"gitleaks"`
	Eslint   ToolToggle `json:"eslint"`
	Tsc      ToolToggle `json:"tsc"`
	LLM      LLMConfig  `json:"llm"`
}

// ToolToggle enables a wrapped tool.
type ToolToggle struct {
	Enabled bool `json:"enabled"`
}

// LLMConfig controls the L3 reviewer. It is off by default: L3 costs money and can be
// wrong, so enabling it is a deliberate, budgeted decision (CODE_SCAN.md §8.4).
type LLMConfig struct {
	Enabled         bool    `json:"enabled"`
	ModelTier       string  `json:"model_tier"`
	MaxChunksPerRun int     `json:"max_chunks_per_run"`
	BudgetUSDPerRun float64 `json:"budget_usd_per_run"`
	MinConfidence   string  `json:"min_confidence"`
}

// Default returns the configuration used when no file is present.
//
// The defaults are exactly the Phase 1+2 scope: L1 and L2 only, L3 off.
func Default() Config {
	return Config{
		Version: 1,
		Scope: ScopeConfig{
			Include: []string{"backend/internal/**", "backend/cmd/**", "web/**", "backend/database/**", "backend/prompts/**", "backend/i18n/**", "backend/tools/scholarscan/**"},
			Exclude: []string{"**/*_gen.go", "**/node_modules/**", "web/**/.next/**", "**/testdata/**"},
		},
		Analyzers: AnalyzerConfig{
			Layers:   []string{"L1", "L2"},
			Golangci: ToolToggle{Enabled: true},
			Gosec:    ToolToggle{Enabled: true},
			Gitleaks: ToolToggle{Enabled: true},
			Eslint:   ToolToggle{Enabled: true},
			Tsc:      ToolToggle{Enabled: true},
			LLM:      LLMConfig{Enabled: false, ModelTier: "standard", MaxChunksPerRun: 40, BudgetUSDPerRun: 2.00, MinConfidence: "medium"},
		},
		SeverityOverrides: map[string]findings.Severity{},
		Gate:              policy.DefaultGate(),
	}
}

// Load reads the config from the repo root, falling back to defaults when absent.
func Load(root string) (Config, error) {
	path := filepath.Join(root, DefaultPath)
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return Default(), nil
		}
		return Config{}, fmt.Errorf("config: read %s: %w", path, err)
	}

	parsed, err := parseYAML(string(raw))
	if err != nil {
		return Config{}, fmt.Errorf("config: parse %s: %w", path, err)
	}
	if err := parsed.Validate(); err != nil {
		return Config{}, fmt.Errorf("config: %s: %w", path, err)
	}
	return parsed, nil
}

// Validate rejects a configuration that would make the scan meaningless.
func (c *Config) Validate() error {
	if c.Version <= 0 {
		return fmt.Errorf("version must be set")
	}
	for _, layer := range c.Analyzers.Layers {
		switch strings.ToUpper(layer) {
		case "L1", "L2", "L3":
		default:
			return fmt.Errorf("unknown analysis layer %q", layer)
		}
	}
	if len(c.Gate.FailOn) == 0 {
		return fmt.Errorf("gate.fail_on must list at least one severity")
	}
	for _, severity := range c.Gate.FailOn {
		if !severity.Valid() {
			return fmt.Errorf("gate.fail_on contains unknown severity %q", severity)
		}
	}
	if c.Gate.MaxNewMajor < 0 {
		return fmt.Errorf("gate.max_new_major must not be negative")
	}
	for ruleID, severity := range c.SeverityOverrides {
		if !severity.Valid() {
			return fmt.Errorf("severity_overrides[%q] is not a valid severity", ruleID)
		}
	}
	// A gate that does not fail on blockers can never protect anything.
	hasBlocker := false
	for _, severity := range c.Gate.FailOn {
		if severity == findings.Blocker {
			hasBlocker = true
		}
	}
	if !hasBlocker {
		return fmt.Errorf("gate.fail_on must include blocker; a gate that ignores blockers protects nothing")
	}
	return nil
}

// LayerEnabled reports whether a layer runs.
func (c Config) LayerEnabled(layer findings.Layer) bool {
	for _, configured := range c.Analyzers.Layers {
		if strings.EqualFold(configured, string(layer)) {
			return true
		}
	}
	return false
}

// ApplyOverrides raises or lowers configured severities in place.
func (c Config) ApplyOverrides(list []findings.Finding) {
	if len(c.SeverityOverrides) == 0 {
		return
	}
	for i := range list {
		if severity, ok := c.SeverityOverrides[list[i].RuleID]; ok {
			list[i].Severity = severity
		}
	}
}
