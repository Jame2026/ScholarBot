package parser

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"unicode/utf8"

	"golang.org/x/text/unicode/norm"

	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
)

// readFixture loads a testdata file as bytes.
func readFixture(t *testing.T, name string) []byte {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("testdata", name))
	if err != nil {
		t.Fatalf("read fixture %s: %v", name, err)
	}
	return raw
}

func TestRegistryResolvesByExtension(t *testing.T) {
	t.Parallel()

	registry := NewRegistry(Docx{})
	if !registry.Supported("lesson.docx") {
		t.Fatal("expected .docx to be supported")
	}
	if registry.Supported("lesson.pdf") {
		t.Fatal(".pdf must not be supported until a parser exists")
	}
	parser, err := registry.For("ជំពូកទី១.DOCX")
	if err != nil {
		t.Fatalf("For() error = %v", err)
	}
	if parser == nil {
		t.Fatal("expected a parser")
	}
	if _, err := registry.For("nope.txt"); err == nil {
		t.Fatal("expected an error for an unsupported extension")
	}
}

func TestDocxParsesKhmerChaptersAndLessons(t *testing.T) {
	t.Parallel()

	content := readFixture(t, "khmer_lesson.docx")
	document, err := Docx{}.Parse("khmer_lesson.docx", content)
	if err != nil {
		t.Fatalf("Parse() error = %v", err)
	}

	if document.Title != "khmer_lesson" {
		t.Fatalf("title = %q", document.Title)
	}
	if len(document.Lessons) != 2 {
		t.Fatalf("lessons = %d, want 2", len(document.Lessons))
	}

	first := document.Lessons[0]
	if first.ChapterNumber != 1 {
		t.Fatalf("chapter = %d, want 1", first.ChapterNumber)
	}
	if !strings.HasPrefix(first.ChapterTitle, "ជំពូក") {
		t.Fatalf("chapter title = %q", first.ChapterTitle)
	}
	if first.LessonNumber != 1 {
		t.Fatalf("lesson number = %d, want 1", first.LessonNumber)
	}
	if !strings.HasPrefix(first.Title, "មេរៀន") {
		t.Fatalf("lesson title = %q", first.Title)
	}
	if len(first.Sections) != 4 {
		t.Fatalf("sections = %d, want 4: %#v", len(first.Sections), first.Sections)
	}

	types := make([]string, 0, len(first.Sections))
	for _, section := range first.Sections {
		types = append(types, section.Type)
	}
	wantTypes := []string{ingestion.SectionText, ingestion.SectionExample, ingestion.SectionExercise, ingestion.SectionSummary}
	for i, want := range wantTypes {
		if types[i] != want {
			t.Fatalf("section %d type = %q, want %q (all: %#v)", i, types[i], want, types)
		}
	}

	second := document.Lessons[1]
	if second.LessonNumber != 2 {
		t.Fatalf("second lesson number = %d, want 2", second.LessonNumber)
	}
	if second.ChapterNumber != 1 {
		t.Fatalf("second lesson chapter = %d, want 1 (same chapter)", second.ChapterNumber)
	}
}

func TestDocxNormalizesKhmerToNFC(t *testing.T) {
	t.Parallel()

	content := readFixture(t, "khmer_lesson.docx")
	document, err := Docx{}.Parse("khmer_lesson.docx", content)
	if err != nil {
		t.Fatalf("Parse() error = %v", err)
	}
	for _, lesson := range document.Lessons {
		for _, section := range lesson.Sections {
			if !isNFC(section.BodyKm) {
				t.Fatalf("section body is not NFC: %q", section.BodyKm)
			}
		}
		if !isNFC(lesson.Title) {
			t.Fatalf("lesson title is not NFC: %q", lesson.Title)
		}
	}
}

func TestDocxRejectsNonWordInput(t *testing.T) {
	t.Parallel()

	if _, err := (Docx{}).Parse("broken.docx", []byte("not a zip")); err == nil {
		t.Fatal("expected an error for a non-zip input")
	}
}

func TestDocxRejectsEmptyDocument(t *testing.T) {
	t.Parallel()

	// A zip without word/document.xml is not a usable document.
	if _, err := (Docx{}).Parse("empty.docx", []byte("PK\x03\x04")); err == nil {
		t.Fatal("expected an error for a document with no document.xml")
	}
}

func TestBuildSectionsClassifiesKhmerMarkers(t *testing.T) {
	t.Parallel()

	sections := buildSections([]string{
		"អត្ថបទធម្មតា។",
		"ឧទាហរណ៍៖ ការពន្យល់។",
		"លំហាត់៖ ចូរគណនា។",
		"សេចក្តីសង្ខេប៖ សរុប។",
	})
	if len(sections) != 4 {
		t.Fatalf("sections = %d", len(sections))
	}
	want := []string{"text", "example", "exercise", "summary"}
	for i, section := range sections {
		if section.Type != want[i] {
			t.Fatalf("section %d = %q, want %q", i, section.Type, want[i])
		}
	}
}

func isNFC(text string) bool {
	if !utf8.ValidString(text) {
		return false
	}
	return norm.NFC.IsNormalString(text)
}
