package ingestion

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"path"
	"strings"

	"github.com/Jame2026/ScholarBot/internal/support/khmer"
)

// Registry resolves a parser for a source filename. It is the seam that lets
// ingestion accept new source formats without touching the service: adding a
// parser means registering one more value.
type Registry struct {
	byExtension map[string]Parser
}

// NewRegistry builds a registry from the given parsers.
func NewRegistry(parsers ...Parser) *Registry {
	registry := &Registry{byExtension: map[string]Parser{}}
	for _, p := range parsers {
		if p == nil {
			continue
		}
		for _, extension := range p.Extensions() {
			registry.byExtension[strings.ToLower(extension)] = p
		}
	}
	return registry
}

// For returns the parser registered for the filename's extension.
func (r *Registry) For(filename string) (Parser, error) {
	extension := strings.ToLower(path.Ext(filename))
	parser, ok := r.byExtension[extension]
	if !ok {
		return nil, fmt.Errorf("ingestion: no parser registered for %q", extension)
	}
	return parser, nil
}

// Supported reports whether a filename can be parsed. Directory scans use it to
// skip non-document files without treating them as failures.
func (r *Registry) Supported(filename string) bool {
	_, ok := r.byExtension[strings.ToLower(path.Ext(filename))]
	return ok
}

// Docx parses .docx files: the Khmer lesson sources are Word documents.
//
// The parser reads only word/document.xml and keeps paragraph text in order. It
// deliberately does not interpret styling: a heading is recognized by the Khmer
// lesson structure markers, not by Word style ids, so the same rules work for
// documents produced by different offices.
type Docx struct{}

// Extensions returns the handled extensions.
func (Docx) Extensions() []string { return []string{".docx"} }

// Parse extracts paragraphs and groups them into chapters and lessons.
func (Docx) Parse(filename string, content []byte) (ParsedDocument, error) {
	reader, err := zip.NewReader(bytes.NewReader(content), int64(len(content)))
	if err != nil {
		return ParsedDocument{}, fmt.Errorf("ingestion: open docx %s: %w", filename, err)
	}

	var documentXML []byte
	for _, file := range reader.File {
		if file.Name == "word/document.xml" {
			readCloser, openErr := file.Open()
			if openErr != nil {
				return ParsedDocument{}, fmt.Errorf("ingestion: open document.xml: %w", openErr)
			}
			documentXML, err = readAllLimited(readCloser, 32<<20)
			readCloser.Close()
			if err != nil {
				return ParsedDocument{}, fmt.Errorf("ingestion: read document.xml: %w", err)
			}
			break
		}
	}
	if documentXML == nil {
		return ParsedDocument{}, fmt.Errorf("ingestion: %s is not a Word document (no word/document.xml)", filename)
	}

	paragraphs, err := extractParagraphs(documentXML)
	if err != nil {
		return ParsedDocument{}, fmt.Errorf("ingestion: parse document.xml: %w", err)
	}

	title := strings.TrimSuffix(path.Base(filename), path.Ext(filename))
	lessons, err := groupIntoLessons(paragraphs)
	if err != nil {
		return ParsedDocument{}, err
	}
	return ParsedDocument{Title: title, Lessons: lessons}, nil
}

// extractParagraphs reads every <w:t> run grouped by <w:p> paragraph.
func extractParagraphs(documentXML []byte) ([]string, error) {
	decoder := xml.NewDecoder(bytes.NewReader(documentXML))
	var paragraphs []string
	var current strings.Builder
	inParagraph := false
	inText := 0

	for {
		token, err := decoder.Token()
		if err != nil {
			if err.Error() == "EOF" {
				break
			}
			return nil, err
		}
		switch element := token.(type) {
		case xml.StartElement:
			switch element.Name.Local {
			case "p":
				inParagraph = true
				current.Reset()
			case "t":
				inText++
			}
		case xml.EndElement:
			switch element.Name.Local {
			case "p":
				if inParagraph {
					if text := strings.TrimSpace(current.String()); text != "" {
						paragraphs = append(paragraphs, text)
					}
				}
				inParagraph = false
			case "t":
				if inText > 0 {
					inText--
				}
			}
		case xml.CharData:
			if inParagraph && inText > 0 {
				current.Write(element)
			}
		}
	}
	return paragraphs, nil
}

// chapterMarkers and lessonMarkers are the Khmer headings used by the source
// documents ("ជំពូក" chapter, "មេរៀន" lesson). Matching happens on normalized text.
var (
	chapterMarkers = []string{"ជំពូក", "ជំពូកទី"}
	lessonMarkers  = []string{"មេរៀន", "មេរៀនទី"}
)

// groupIntoLessons splits paragraphs into chapters and lessons. A paragraph that
// starts with a chapter marker opens a chapter; a lesson marker opens a lesson;
// everything else becomes lesson body text.
//
// Documents whose structure cannot be inferred are reported as unparseable rather
// than guessed at, per CONVENTIONS.md §11.
func groupIntoLessons(paragraphs []string) ([]ParsedLesson, error) {
	if len(paragraphs) == 0 {
		return nil, fmt.Errorf("ingestion: document has no readable text")
	}

	type lessonDraft struct {
		chapterNumber int
		chapterTitle  string
		lessonNumber  int
		title         string
		body          []string
	}

	var drafts []lessonDraft
	var current *lessonDraft
	chapterNumber := 0
	chapterTitle := ""
	lessonNumber := 0

	flush := func() {
		if current != nil {
			drafts = append(drafts, *current)
			current = nil
		}
	}

	for _, paragraph := range paragraphs {
		normalized, err := khmer.Normalize(paragraph)
		if err != nil {
			return nil, fmt.Errorf("ingestion: paragraph is not valid UTF-8")
		}

		switch {
		case startsWithAny(normalized, chapterMarkers):
			flush()
			chapterNumber++
			chapterTitle = normalized
			lessonNumber = 0
		case startsWithAny(normalized, lessonMarkers):
			flush()
			lessonNumber++
			current = &lessonDraft{
				chapterNumber: chapterNumber,
				chapterTitle:  chapterTitle,
				lessonNumber:  lessonNumber,
				title:         normalized,
			}
		default:
			if current == nil {
				// Body text before any lesson marker: keep it under an implicit first
				// lesson so nothing is silently dropped.
				lessonNumber++
				current = &lessonDraft{
					chapterNumber: maxInt(chapterNumber, 1),
					chapterTitle:  chapterTitle,
					lessonNumber:  lessonNumber,
					title:         firstSentence(normalized),
				}
			}
			current.body = append(current.body, normalized)
		}
	}
	flush()

	lessons := make([]ParsedLesson, 0, len(drafts))
	for _, draft := range drafts {
		lesson := ParsedLesson{
			ChapterNumber: draft.chapterNumber,
			ChapterTitle:  draft.chapterTitle,
			LessonNumber:  draft.lessonNumber,
			Title:         draft.title,
			Sections:      buildSections(draft.body),
		}
		if len(draft.body) > 0 {
			lesson.Summary = khmer.TruncateEllipsis(draft.body[0], 160)
		}
		lessons = append(lessons, lesson)
	}
	return lessons, nil
}

// buildSections turns body paragraphs into typed sections. Exercise and summary
// paragraphs are recognized by their Khmer lead-in; the rest are text sections.
func buildSections(paragraphs []string) []ParsedSection {
	if len(paragraphs) == 0 {
		return nil
	}
	sections := make([]ParsedSection, 0, len(paragraphs))
	exerciseMarkers := []string{"លំហាត់", "ចម្លើយ", "សំណួរ"}
	summaryMarkers := []string{"សេចក្តីសង្ខេប", "សង្ខេប"}

	for _, paragraph := range paragraphs {
		sectionType := SectionText
		switch {
		case startsWithAny(paragraph, exerciseMarkers):
			sectionType = SectionExercise
		case startsWithAny(paragraph, summaryMarkers):
			sectionType = SectionSummary
		case strings.HasPrefix(paragraph, "ឧទាហរណ៍"):
			sectionType = SectionExample
		}
		sections = append(sections, ParsedSection{
			Type:   sectionType,
			BodyKm: paragraph,
		})
	}
	return sections
}

func startsWithAny(text string, prefixes []string) bool {
	for _, prefix := range prefixes {
		if strings.HasPrefix(strings.TrimSpace(text), prefix) {
			return true
		}
	}
	return false
}

func firstSentence(text string) string {
	sentences := khmer.SplitSentences(text)
	if len(sentences) == 0 {
		return khmer.TruncateEllipsis(text, 60)
	}
	return khmer.TruncateEllipsis(sentences[0], 60)
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

// readAllLimited reads at most limit bytes so a hostile or corrupt document
// cannot exhaust memory.
func readAllLimited(reader interface{ Read([]byte) (int, error) }, limit int64) ([]byte, error) {
	var buffer bytes.Buffer
	chunk := make([]byte, 32*1024)
	var total int64
	for {
		n, err := reader.Read(chunk)
		if n > 0 {
			total += int64(n)
			if total > limit {
				return nil, fmt.Errorf("ingestion: document exceeds %d bytes", limit)
			}
			buffer.Write(chunk[:n])
		}
		if err != nil {
			if err.Error() == "EOF" {
				return buffer.Bytes(), nil
			}
			return nil, err
		}
	}
}
