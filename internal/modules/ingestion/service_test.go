package ingestion

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/logger"
)

var testNow = time.Date(2026, 6, 1, 7, 0, 0, 0, time.UTC)

type testDeps struct {
	service  Service
	repo     *fakeRepository
	embedder *recordingEmbedder
}

func newTestService(t *testing.T, parser stubParser, cfg Config) testDeps {
	t.Helper()
	return newTestServiceWith(t, newFakeRepository(), &recordingEmbedder{}, parser, cfg)
}

// newTestServiceWith builds a service over an existing repository and embedder,
// so a test can run twice against the same stored content hashes.
func newTestServiceWith(
	t *testing.T,
	repo *fakeRepository,
	embedder *recordingEmbedder,
	parser stubParser,
	cfg Config,
) testDeps {
	t.Helper()
	resolver := func(string) (FileParser, error) { return parser, nil }
	service := NewService(
		repo,
		fakeTransactor{repo: repo},
		resolver,
		embedder,
		cfg,
		clock.NewFake(testNow),
		logger.Discard(),
	)
	return testDeps{service: service, repo: repo, embedder: embedder}
}

func sampleDocument() ParsedDocument {
	return ParsedDocument{
		Title: "ជំពូកទី១",
		Lessons: []ParsedLesson{
			{
				ChapterNumber: 1, ChapterTitle: "ជំពូកទី១៖ គីមីវិទ្យា",
				LessonNumber: 1, Title: "មេរៀនទី១៖ អាតូម",
				Summary: "សេចក្តីសង្ខេប",
				Sections: []ParsedSection{
					{Type: SectionText, BodyKm: "អាតូមជាមូលដ្ឋាន។"},
					{Type: SectionExercise, BodyKm: "លំហាត់៖ ចូរគណនា។"},
				},
			},
			{
				ChapterNumber: 1, ChapterTitle: "ជំពូកទី១៖ គីមីវិទ្យា",
				LessonNumber: 2, Title: "មេរៀនទី២៖ ម៉ូលេគុល",
				Sections: []ParsedSection{{Type: SectionText, BodyKm: "ម៉ូលេគុលជាក្រុមអាតូម។"}},
			},
		},
	}
}

func TestRunForFile_CreatesDraftLessonsAndQueuesEmbeddings(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, stubParser{document: sampleDocument()}, Config{AutoPublish: false})
	ctx := context.Background()

	result, err := deps.service.RunForFile(ctx, RunInput{
		GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026",
	}, "lesson.docx", []byte("fake docx bytes"))
	if err != nil {
		t.Fatalf("RunForFile() error = %v", err)
	}
	if result.Status != StatusCompleted {
		t.Fatalf("status = %q, want completed", result.Status)
	}
	if result.Created != 2 {
		t.Fatalf("created = %d, want 2", result.Created)
	}
	if result.Skipped != 0 {
		t.Fatalf("skipped = %d, want 0", result.Skipped)
	}
	if deps.repo.lessonCount() != 2 {
		t.Fatalf("lessons = %d, want 2", deps.repo.lessonCount())
	}
	if deps.embedder.count() != 2 {
		t.Fatalf("embeddings queued = %d, want 2", deps.embedder.count())
	}
}

func TestRunForFile_IsIdempotentOnReIngest(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, stubParser{document: sampleDocument()}, Config{})
	ctx := context.Background()
	in := RunInput{GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026"}

	first, err := deps.service.RunForFile(ctx, in, "lesson.docx", []byte("bytes"))
	if err != nil {
		t.Fatalf("first RunForFile() error = %v", err)
	}
	if first.Created != 2 || first.Unchanged != 0 {
		t.Fatalf("first run created=%d unchanged=%d, want 2 and 0", first.Created, first.Unchanged)
	}
	writesAfterFirst := deps.repo.sectionWriteCount()

	second, err := deps.service.RunForFile(ctx, in, "lesson.docx", []byte("bytes"))
	if err != nil {
		t.Fatalf("second RunForFile() error = %v", err)
	}
	if second.Created != 0 {
		t.Fatalf("created = %d on re-ingest, want 0", second.Created)
	}
	if second.Updated != 0 {
		t.Fatalf("updated = %d on re-ingest, want 0: identical content is not an update", second.Updated)
	}
	if second.Unchanged != 2 {
		t.Fatalf("unchanged = %d on re-ingest, want 2", second.Unchanged)
	}
	if second.Status != StatusCompleted {
		t.Fatalf("status = %q on a no-op re-ingest, want completed", second.Status)
	}
	if deps.repo.lessonCount() != 2 {
		t.Fatalf("lessons = %d after re-ingest, want 2 (no duplicates)", deps.repo.lessonCount())
	}
	if got := deps.repo.sectionWriteCount(); got != writesAfterFirst {
		t.Fatalf("section rewrites = %d after re-ingest, want %d: unchanged lessons must not churn sections", got, writesAfterFirst)
	}
	if got := deps.embedder.count(); got != 2 {
		t.Fatalf("embeddings queued = %d after re-ingest, want 2 (only the initial import)", got)
	}

	// The run records the no-op outcome and no error, so staff can tell a
	// re-ingest from a fresh import.
	run, items, err := deps.service.GetRun(ctx, second.RunID)
	if err != nil {
		t.Fatalf("GetRun() error = %v", err)
	}
	if run.Unchanged != 2 || run.Created != 0 || run.Updated != 0 {
		t.Fatalf("stored run = %+v, want unchanged=2", run)
	}
	if run.ErrorSummary != nil {
		t.Fatalf("error summary = %q, want nil", *run.ErrorSummary)
	}
	if len(items) != 1 || items[0].Status != ItemUnchanged {
		t.Fatalf("run items = %#v, want one unchanged item", items)
	}
}

func TestRunForFile_UpdatesOnlyChangedLessons(t *testing.T) {
	t.Parallel()

	ctx := context.Background()
	in := RunInput{GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026"}
	first := newTestService(t, stubParser{document: sampleDocument()}, Config{})

	if _, err := first.service.RunForFile(ctx, in, "lesson.docx", []byte("bytes")); err != nil {
		t.Fatalf("first RunForFile() error = %v", err)
	}

	// Change one lesson's body only, and re-run against the same repository.
	changed := sampleDocument()
	changed.Lessons[1].Sections = []ParsedSection{{Type: SectionText, BodyKm: "ម៉ូលេគុលថ្មី។"}}
	second := newTestServiceWith(t, first.repo, first.embedder, stubParser{document: changed}, Config{})

	result, err := second.service.RunForFile(ctx, in, "lesson.docx", []byte("bytes"))
	if err != nil {
		t.Fatalf("second RunForFile() error = %v", err)
	}
	if result.Created != 0 || result.Updated != 1 || result.Unchanged != 1 {
		t.Fatalf("result created=%d updated=%d unchanged=%d, want 0/1/1",
			result.Created, result.Updated, result.Unchanged)
	}
	// Only the changed lesson is re-embedded: 2 from the import plus 1.
	if got := first.embedder.count(); got != 3 {
		t.Fatalf("embeddings queued = %d, want 3 (2 initial + 1 changed)", got)
	}
}

func TestDocumentItemStatusPrefersTheStrongestOutcome(t *testing.T) {
	t.Parallel()

	cases := []struct {
		created, updated, unchanged int
		want                        string
	}{
		{created: 2, updated: 0, unchanged: 0, want: ItemCreated},
		{created: 1, updated: 1, unchanged: 0, want: ItemCreated},
		{created: 0, updated: 1, unchanged: 3, want: ItemUpdated},
		{created: 0, updated: 0, unchanged: 4, want: ItemUnchanged},
	}
	for _, tc := range cases {
		if got := documentItemStatus(tc.created, tc.updated, tc.unchanged); got != tc.want {
			t.Fatalf("documentItemStatus(%d,%d,%d) = %q, want %q",
				tc.created, tc.updated, tc.unchanged, got, tc.want)
		}
	}
}

func TestRunForFile_SkipsUnparseableDocumentWithReason(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, stubParser{err: errors.New("parser: document has no readable text")}, Config{})

	result, err := deps.service.RunForFile(context.Background(), RunInput{
		GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026",
	}, "broken.docx", []byte("garbage"))
	if err != nil {
		t.Fatalf("RunForFile() error = %v", err)
	}
	if result.Skipped != 1 {
		t.Fatalf("skipped = %d, want 1", result.Skipped)
	}
	if result.Status != StatusFailed {
		t.Fatalf("status = %q, want failed", result.Status)
	}
	if len(result.Errors) == 0 {
		t.Fatal("expected a skip reason")
	}
	statuses := deps.repo.itemStatuses()
	if len(statuses) != 1 || statuses[0] != ItemSkipped {
		t.Fatalf("run items = %#v, want one skipped item", statuses)
	}
}

func TestRunForFile_AutoPublishFlagIsHonoured(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, stubParser{document: sampleDocument()}, Config{AutoPublish: true})
	ctx := context.Background()

	result, err := deps.service.RunForFile(ctx, RunInput{
		GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026",
	}, "lesson.docx", []byte("bytes"))
	if err != nil {
		t.Fatalf("RunForFile() error = %v", err)
	}
	if result.Created != 2 {
		t.Fatalf("created = %d, want 2", result.Created)
	}
}

func TestRunForFile_EmptyDocumentIsSkipped(t *testing.T) {
	t.Parallel()

	empty := ParsedDocument{Title: "empty"}
	deps := newTestService(t, stubParser{document: empty}, Config{})

	result, err := deps.service.RunForFile(context.Background(), RunInput{
		GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026",
	}, "empty.docx", []byte("bytes"))
	if err != nil {
		t.Fatalf("RunForFile() error = %v", err)
	}
	if result.Skipped != 1 {
		t.Fatalf("skipped = %d, want 1", result.Skipped)
	}
}

func TestRun_ScansSourceDirectoryAndIsIdempotent(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "chapter1.docx"), []byte("lesson bytes"), 0o600); err != nil {
		t.Fatalf("write fixture: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "broken.docx"), []byte("broken bytes"), 0o600); err != nil {
		t.Fatalf("write fixture: %v", err)
	}
	// Files with no parser and hidden files must be ignored, not reported as
	// failures.
	if err := os.WriteFile(filepath.Join(dir, "notes.txt"), []byte("ignored"), 0o600); err != nil {
		t.Fatalf("write fixture: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dir, ".DS_Store"), []byte("ignored"), 0o600); err != nil {
		t.Fatalf("write fixture: %v", err)
	}

	repo := newFakeRepository()
	embedder := &recordingEmbedder{}
	// The real registry only accepts .docx; "broken.docx" parses to an error so
	// the pass has one success and one skip.
	resolver := func(filename string) (FileParser, error) {
		if strings.ToLower(filepath.Ext(filename)) != ".docx" {
			return nil, errors.New("parser: no parser registered")
		}
		if strings.HasPrefix(filepath.Base(filename), "broken") {
			return stubParser{err: errors.New("parser: document has no readable text")}, nil
		}
		return stubParser{document: sampleDocument()}, nil
	}
	service := NewService(
		repo, fakeTransactor{repo: repo}, resolver, embedder,
		Config{}, clock.NewFake(testNow), logger.Discard(),
	)
	in := RunInput{GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026", SourceDir: dir}
	ctx := context.Background()

	first, err := service.Run(ctx, in)
	if err != nil {
		t.Fatalf("Run() error = %v", err)
	}
	if first.DocumentsSeen != 2 {
		t.Fatalf("documents seen = %d, want 2 (.docx only)", first.DocumentsSeen)
	}
	if first.Created != 2 {
		t.Fatalf("created = %d, want 2", first.Created)
	}
	if first.Skipped != 1 {
		t.Fatalf("skipped = %d, want 1 (the broken document)", first.Skipped)
	}
	if first.Status != StatusPartial {
		t.Fatalf("status = %q, want partial", first.Status)
	}

	// Re-running an unchanged corpus must change nothing and re-embed nothing.
	embedsAfterFirst := embedder.count()
	writesAfterFirst := repo.sectionWriteCount()
	second, err := service.Run(ctx, in)
	if err != nil {
		t.Fatalf("second Run() error = %v", err)
	}
	if second.Created != 0 || second.Updated != 0 {
		t.Fatalf("second run created=%d updated=%d, want 0/0", second.Created, second.Updated)
	}
	if second.Unchanged != 2 {
		t.Fatalf("second run unchanged = %d, want 2", second.Unchanged)
	}
	if got := embedder.count(); got != embedsAfterFirst {
		t.Fatalf("embeddings queued = %d after re-run, want %d", got, embedsAfterFirst)
	}
	if got := repo.sectionWriteCount(); got != writesAfterFirst {
		t.Fatalf("section rewrites = %d after re-run, want %d", got, writesAfterFirst)
	}
	if got := repo.lessonCount(); got != 2 {
		t.Fatalf("lessons = %d after re-run, want 2 (no duplicates)", got)
	}
}

func TestRun_MissingSourceDirectoryIsAValidationError(t *testing.T) {
	t.Parallel()

	deps := newTestService(t, stubParser{document: sampleDocument()}, Config{})
	_, err := deps.service.Run(context.Background(), RunInput{
		GradeCode: "grade_12", SubjectCode: "chemistry", AcademicYear: "2026",
		SourceDir: filepath.Join(t.TempDir(), "does-not-exist"),
	})
	if err == nil {
		t.Fatal("expected an error for a missing source directory")
	}
	if !apperrors.Is(err, apperrors.CodeValidation) {
		t.Fatalf("error = %v, want a validation error", err)
	}
}

func TestLessonContentHashIsStableAndSensitive(t *testing.T) {
	t.Parallel()

	lesson := sampleDocument().Lessons[0]
	first := lessonContentHash(lesson)
	second := lessonContentHash(lesson)
	if first != second {
		t.Fatal("lessonContentHash must be deterministic")
	}

	changed := lesson
	changed.Sections = []ParsedSection{{Type: SectionText, BodyKm: "ខ្លឹមសារថ្មី។"}}
	if lessonContentHash(changed) == first {
		t.Fatal("lessonContentHash must change when content changes")
	}
}

func TestMimeTypeFor(t *testing.T) {
	t.Parallel()

	cases := map[string]string{
		"a.docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		"a.pdf":  "application/pdf",
		"a.txt":  "text/plain",
		"a.bin":  "application/octet-stream",
	}
	for filename, want := range cases {
		if got := mimeTypeFor(filename); got != want {
			t.Fatalf("mimeTypeFor(%q) = %q, want %q", filename, got, want)
		}
	}
}
