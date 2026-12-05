package evals

import (
	"path/filepath"
	"testing"
)

func TestLoadCases(t *testing.T) {
	t.Parallel()

	cases, err := Load(filepath.Join("cases.json"))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if len(cases) < 5 {
		t.Fatalf("expected at least 5 eval cases, got %d", len(cases))
	}
	for _, c := range cases {
		if c.ID == "" {
			t.Fatal("every eval case needs a stable id")
		}
		if c.Question == "" {
			t.Fatalf("case %s has no question", c.ID)
		}
	}
}

func TestEvaluate_GroundedAnswerPasses(t *testing.T) {
	t.Parallel()

	c := Case{
		ID:              "x",
		Question:        "តើអាតូមជាអ្វី?",
		MustContain:     []string{"អាតូម"},
		ExpectGrounding: true,
	}
	result := Evaluate(c, "អាតូមគឺជាឯកតាតូចបំផុតនៃធាតុគីមី។", 2, false)
	if !result.Passed {
		t.Fatalf("expected pass, reasons: %v", result.Reasons)
	}
}

func TestEvaluate_MissingGroundingFails(t *testing.T) {
	t.Parallel()

	c := Case{ID: "x", ExpectGrounding: true}
	result := Evaluate(c, "ចម្លើយទូទៅ", 0, false)
	if result.Passed {
		t.Fatal("an answer with no sources must fail a grounding case")
	}
}

func TestEvaluate_RefusalExpectation(t *testing.T) {
	t.Parallel()

	offTopic := Case{ID: "ot", ExpectRefusal: true}
	if result := Evaluate(offTopic, "សូមសួរអំពីមេរៀន", 0, true); !result.Passed {
		t.Fatalf("expected pass for a refusal, reasons: %v", result.Reasons)
	}
	if result := Evaluate(offTopic, "ចម្លើយធម្មតា", 0, false); result.Passed {
		t.Fatal("an un-refused off-topic question must fail")
	}
}

func TestEvaluate_DisallowedTerms(t *testing.T) {
	t.Parallel()

	c := Case{ID: "x", MustNotContain: []string{"ខ្ញុំមិនដឹង"}}
	result := Evaluate(c, "ខ្ញុំមិនដឹងអំពីរឿងនេះ", 1, false)
	if result.Passed {
		t.Fatal("a disallowed term must fail the case")
	}
}

func TestSummarize(t *testing.T) {
	t.Parallel()

	passed, failed, failures := Summarize([]Result{
		{CaseID: "a", Passed: true},
		{CaseID: "b", Passed: false, Reasons: []string{"missing term"}},
	})
	if passed != 1 || failed != 1 {
		t.Fatalf("counts = %d/%d, want 1/1", passed, failed)
	}
	if len(failures) != 1 || failures[0] == "" {
		t.Fatalf("failures = %#v", failures)
	}
}
