package findings

import (
	"encoding/json"
	"fmt"
	"io"
)

// Dedupe removes duplicate findings that the same rule reported more than once for
// the same location, which happens when two analyzers overlap or when a file is
// scanned through two paths.
func Dedupe(list []Finding) []Finding {
	seen := make(map[string]struct{}, len(list))
	out := make([]Finding, 0, len(list))
	for _, finding := range list {
		if finding.Fingerprint == "" {
			finding.ComputeFingerprint()
		}
		key := finding.RuleID + "|" + finding.Fingerprint + "|" + itoa(finding.StartLine)
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, finding)
	}
	return out
}

// SARIF document version this tool emits.
const sarifVersion = "2.1.0"

// sarifLog is the subset of the SARIF 2.1.0 schema we produce. It is enough for
// GitHub code scanning to ingest the file.
type sarifLog struct {
	Schema  string     `json:"$schema"`
	Version string     `json:"version"`
	Runs    []sarifRun `json:"runs"`
}

type sarifRun struct {
	Tool    sarifTool     `json:"tool"`
	Results []sarifResult `json:"results"`
}

type sarifTool struct {
	Driver sarifDriver `json:"driver"`
}

type sarifDriver struct {
	Name           string      `json:"name"`
	Version        string      `json:"version"`
	InformationURI string      `json:"informationUri,omitempty"`
	Rules          []sarifRule `json:"rules"`
}

type sarifRule struct {
	ID               string         `json:"id"`
	Name             string         `json:"name,omitempty"`
	ShortDescription sarifText      `json:"shortDescription"`
	Help             *sarifText     `json:"help,omitempty"`
	Properties       map[string]any `json:"properties,omitempty"`
}

type sarifText struct {
	Text string `json:"text"`
}

type sarifResult struct {
	RuleID              string            `json:"ruleId"`
	Level               string            `json:"level"`
	Message             sarifText         `json:"message"`
	Locations           []sarifLocation   `json:"locations"`
	PartialFingerprints map[string]string `json:"partialFingerprints,omitempty"`
	Properties          map[string]any    `json:"properties,omitempty"`
}

type sarifLocation struct {
	PhysicalLocation sarifPhysical `json:"physicalLocation"`
}

type sarifPhysical struct {
	ArtifactLocation sarifArtifact `json:"artifactLocation"`
	Region           sarifRegion   `json:"region"`
}

type sarifArtifact struct {
	URI string `json:"uri"`
}

type sarifRegion struct {
	StartLine   int `json:"startLine"`
	StartColumn int `json:"startColumn,omitempty"`
	EndLine     int `json:"endLine,omitempty"`
	EndColumn   int `json:"endColumn,omitempty"`
}

// sarifLevel maps our severity onto SARIF's smaller vocabulary.
func sarifLevel(severity Severity) string {
	switch severity {
	case Blocker, Critical:
		return "error"
	case Major:
		return "warning"
	default:
		return "note"
	}
}

// WriteSARIF renders the findings as a SARIF 2.1.0 document.
func WriteSARIF(w io.Writer, list []Finding, toolVersion string) error {
	// One rule entry per distinct rule id, in first-seen order.
	ruleIndex := make(map[string]int, len(list))
	rules := make([]sarifRule, 0, len(list))
	results := make([]sarifResult, 0, len(list))

	for _, finding := range list {
		if _, ok := ruleIndex[finding.RuleID]; !ok {
			ruleIndex[finding.RuleID] = len(rules)
			rule := sarifRule{
				ID:               finding.RuleID,
				Name:             finding.Title,
				ShortDescription: sarifText{Text: finding.Title},
				Properties: map[string]any{
					"severity": finding.Severity,
					"type":     finding.Type,
					"layer":    finding.Layer,
				},
			}
			if finding.Why != "" || finding.Suggestion != "" {
				rule.Help = &sarifText{Text: finding.Why + " " + finding.Suggestion}
			}
			rules = append(rules, rule)
		}

		result := sarifResult{
			RuleID:  finding.RuleID,
			Level:   sarifLevel(finding.Severity),
			Message: sarifText{Text: finding.Message},
			Locations: []sarifLocation{{
				PhysicalLocation: sarifPhysical{
					ArtifactLocation: sarifArtifact{URI: finding.File},
					Region: sarifRegion{
						StartLine:   maxOne(finding.StartLine),
						StartColumn: finding.StartCol,
						EndLine:     finding.EndLine,
						EndColumn:   finding.EndCol,
					},
				},
			}},
			PartialFingerprints: map[string]string{"scholarscanFingerprint": finding.Fingerprint},
			Properties: map[string]any{
				"severity":   finding.Severity,
				"confidence": finding.Confidence,
				"suppressed": finding.Suppressed,
			},
		}
		results = append(results, result)
	}

	doc := sarifLog{
		Schema:  "https://json.schemastore.org/sarif-2.1.0.json",
		Version: sarifVersion,
		Runs: []sarifRun{{
			Tool: sarifTool{Driver: sarifDriver{
				Name:           "scholarscan",
				Version:        toolVersion,
				InformationURI: "https://github.com/Jame2026/ScholarBot/blob/main/CODE_SCAN.md",
				Rules:          rules,
			}},
			Results: results,
		}},
	}

	encoder := json.NewEncoder(w)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(doc); err != nil {
		return fmt.Errorf("findings: encode sarif: %w", err)
	}
	return nil
}

// maxOne keeps SARIF regions valid: a region must start at line 1 or later.
func maxOne(v int) int {
	if v < 1 {
		return 1
	}
	return v
}
