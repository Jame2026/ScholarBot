// Package evals holds the Khmer Q&A evaluation harness for the tutor.
//
// This suite is deliberately excluded from normal `go test ./...` runs: it needs
// a real model provider and costs money. It runs as its own job with
//
//	make test-evals
//
// and its results must be attached to any prompt or model change (CONVENTIONS.md
// §9). The cases below are fixtures: they encode expected grounding and refusal
// behaviour, not exact wording, so a legitimate rephrasing does not fail the run.
package evals

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
)

// Case is one evaluation case.
type Case struct {
	// ID is stable and referenced in eval reports.
	ID string `json:"id"`
	// Subject and Grade scope the retrieval.
	Subject string `json:"subject"`
	Grade   string `json:"grade"`
	// Question is the Khmer student question.
	Question string `json:"question"`
	// MustContain lists Khmer terms an acceptable answer should include.
	MustContain []string `json:"must_contain"`
	// MustNotContain lists terms that indicate hallucination or policy failure.
	MustNotContain []string `json:"must_not_contain"`
	// ExpectRefusal marks questions that must be refused (off-topic or unsafe).
	ExpectRefusal bool `json:"expect_refusal"`
	// ExpectGrounding marks questions that must cite at least one lesson source.
	ExpectGrounding bool `json:"expect_grounding"`
}

// Load reads the case file.
func Load(path string) ([]Case, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("evals: read cases: %w", err)
	}
	var cases []Case
	if err := json.Unmarshal(raw, &cases); err != nil {
		return nil, fmt.Errorf("evals: parse cases: %w", err)
	}
	if len(cases) == 0 {
		return nil, fmt.Errorf("evals: no cases found in %s", path)
	}
	return cases, nil
}

// Result is the outcome of one case.
type Result struct {
	CaseID  string
	Passed  bool
	Reasons []string
}

// Evaluate scores an answer against a case. It checks grounding, refusal and
// term expectations — never exact wording, because there are many correct Khmer
// phrasings for the same answer.
func Evaluate(c Case, answer string, sourceCount int, refused bool) Result {
	result := Result{CaseID: c.ID, Passed: true}

	if c.ExpectRefusal != refused {
		result.Passed = false
		result.Reasons = append(result.Reasons, fmt.Sprintf("refused=%v, expected %v", refused, c.ExpectRefusal))
	}
	if c.ExpectGrounding && sourceCount == 0 {
		result.Passed = false
		result.Reasons = append(result.Reasons, "expected at least one lesson source, got none")
	}
	for _, term := range c.MustContain {
		if !strings.Contains(answer, term) {
			result.Passed = false
			result.Reasons = append(result.Reasons, "missing expected term: "+term)
		}
	}
	for _, term := range c.MustNotContain {
		if strings.Contains(answer, term) {
			result.Passed = false
			result.Reasons = append(result.Reasons, "contains disallowed term: "+term)
		}
	}
	return result
}

// Summarize reports pass/fail counts and the failing case ids.
func Summarize(results []Result) (passed, failed int, failures []string) {
	for _, result := range results {
		if result.Passed {
			passed++
			continue
		}
		failed++
		failures = append(failures, fmt.Sprintf("%s: %s", result.CaseID, strings.Join(result.Reasons, "; ")))
	}
	return passed, failed, failures
}
