// Package prompts loads the versioned LLM prompt templates that live in this
// directory and records which version produced every answer, as required by
// CONVENTIONS.md §9. Prompts are code: they live as files under version control
// and are never inline strings in Go.
//
// The templates are embedded so a deployed binary never depends on the working
// directory, and this package is the single canonical copy.
package prompts

import (
	"embed"
	"fmt"
	"io/fs"
	"sort"
	"strings"
)

// Version identifiers recorded on every llm_requests row.
const (
	TutorAnswerV1   = "tutor_answer.v1.km"
	TutorQuestionV1 = "tutor_question.v1.km"
	TutorScopeV1    = "tutor_scope.v1.km"
	EmbeddingV1     = "embedding.v1"
)

//go:embed *.tmpl
var files embed.FS

// Set is the loaded prompt catalog.
type Set struct {
	templates map[string]string
}

// Load reads every embedded template and indexes it by its version name (the
// filename without the .tmpl suffix).
func Load() (*Set, error) {
	entries, err := fs.ReadDir(files, ".")
	if err != nil {
		return nil, fmt.Errorf("prompts: read embedded templates: %w", err)
	}

	set := &Set{templates: make(map[string]string, len(entries))}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".tmpl") {
			continue
		}
		raw, readErr := files.ReadFile(entry.Name())
		if readErr != nil {
			return nil, fmt.Errorf("prompts: read %s: %w", entry.Name(), readErr)
		}
		version := strings.TrimSuffix(entry.Name(), ".tmpl")
		set.templates[version] = string(raw)
	}
	if len(set.templates) == 0 {
		return nil, fmt.Errorf("prompts: no templates embedded")
	}
	return set, nil
}

// Get returns a template by version.
func (s *Set) Get(version string) (string, error) {
	if s == nil {
		return "", fmt.Errorf("prompts: set is nil")
	}
	template, ok := s.templates[version]
	if !ok {
		return "", fmt.Errorf("prompts: unknown version %q", version)
	}
	return template, nil
}

// Render substitutes {{key}} placeholders and drops the file header comments.
// Unknown placeholders are left intact so a typo is visible in evaluation runs
// rather than silently producing an empty prompt.
func (s *Set) Render(version string, values map[string]string) (string, error) {
	template, err := s.Get(version)
	if err != nil {
		return "", err
	}
	out := StripComments(template)
	for key, value := range values {
		out = strings.ReplaceAll(out, "{{"+key+"}}", value)
	}
	return strings.TrimSpace(out), nil
}

// Versions lists the loaded versions in stable order.
func (s *Set) Versions() []string {
	if s == nil {
		return nil
	}
	out := make([]string, 0, len(s.templates))
	for version := range s.templates {
		out = append(out, version)
	}
	sort.Strings(out)
	return out
}

// StripComments removes the file's leading `#` header comments so a rendered
// prompt does not ship internal notes to the model.
func StripComments(template string) string {
	lines := strings.Split(template, "\n")
	start := 0
	for start < len(lines) && (strings.HasPrefix(strings.TrimSpace(lines[start]), "#") || strings.TrimSpace(lines[start]) == "") {
		start++
	}
	return strings.Join(lines[start:], "\n")
}
