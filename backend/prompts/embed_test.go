package prompts

import (
	"strings"
	"testing"
)

func TestLoadFindsAllTemplates(t *testing.T) {
	t.Parallel()

	set, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	want := []string{EmbeddingV1, TutorAnswerV1, TutorQuestionV1, TutorScopeV1}
	for _, version := range want {
		if _, err := set.Get(version); err != nil {
			t.Fatalf("missing template %q: %v", version, err)
		}
	}
	if got := len(set.Versions()); got != len(want) {
		t.Fatalf("Versions() = %d entries, want %d: %v", got, len(want), set.Versions())
	}
}

func TestRenderSubstitutesPlaceholdersAndStripsComments(t *testing.T) {
	t.Parallel()

	set, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	rendered, err := set.Render(TutorAnswerV1, map[string]string{
		"grade":   "ថ្នាក់ទី១២",
		"subject": "គីមីវិទ្យា",
		"context": "មេរៀនទី១៖ ...",
	})
	if err != nil {
		t.Fatalf("Render() error = %v", err)
	}
	if strings.Contains(rendered, "# ScholarBot") {
		t.Fatal("Rendered prompt must not include header comments")
	}
	if strings.Contains(rendered, "{{grade}}") {
		t.Fatal("Rendered prompt still contains the grade placeholder")
	}
	if !strings.Contains(rendered, "ថ្នាក់ទី១២") {
		t.Fatal("Rendered prompt is missing the substituted grade")
	}
	if !strings.Contains(rendered, "គីមីវិទ្យា") {
		t.Fatal("Rendered prompt is missing the substituted subject")
	}
}

func TestRenderUnknownVersionFails(t *testing.T) {
	t.Parallel()

	set, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if _, err := set.Render("does_not_exist", nil); err == nil {
		t.Fatal("expected an error for an unknown prompt version")
	}
}

func TestTutorPromptDeclaresQuestionsUntrusted(t *testing.T) {
	t.Parallel()

	set, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	question, err := set.Get(TutorQuestionV1)
	if err != nil {
		t.Fatalf("Get() error = %v", err)
	}
	// Prompt-injection defence: the question must be delimited and declared data.
	if !strings.Contains(question, "<<<QUESTION") || !strings.Contains(question, "QUESTION>>>") {
		t.Fatal("question prompt must delimit student input")
	}
	if !strings.Contains(question, "មិនអាចទុកចិត្ត") {
		t.Fatal("question prompt must declare student input as untrusted")
	}
}

func TestSystemPromptEnforcesKhmerAndSafety(t *testing.T) {
	t.Parallel()

	set, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	system, err := set.Get(TutorAnswerV1)
	if err != nil {
		t.Fatalf("Get() error = %v", err)
	}
	for _, want := range []string{"ភាសាខ្មែរ", "អនីតិជន", "ព័ត៌មានផ្ទាល់ខ្លួន", "{{context}}"} {
		if !strings.Contains(system, want) {
			t.Fatalf("system prompt is missing %q", want)
		}
	}
}
