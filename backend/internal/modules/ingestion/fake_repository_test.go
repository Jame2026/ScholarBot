package ingestion

import (
	"context"
	"sync"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// fakeRepository is an in-memory Repository for the ingestion service tests. It
// records what would be written so the test can assert idempotency and skip
// behaviour without a database.
type fakeRepository struct {
	mu            sync.Mutex
	runs          map[int64]*Run
	items         []RunItem
	lessons       map[string]int64 // key: chapterID/number
	lessonHashes  map[string]string
	sectionCounts map[int64]int
	sectionWrites int
	nextID        int64
	nextLessonID  int64
	sources       map[string]SourceRow
	sourceIDs     map[string]int64
}

func newFakeRepository() *fakeRepository {
	return &fakeRepository{
		runs:          map[int64]*Run{},
		lessons:       map[string]int64{},
		lessonHashes:  map[string]string{},
		sectionCounts: map[int64]int{},
		sources:       map[string]SourceRow{},
		sourceIDs:     map[string]int64{},
		nextID:        1,
		nextLessonID:  100,
	}
}

func (f *fakeRepository) WithTx(_ *gorm.DB) Repository { return f }

func (f *fakeRepository) CreateRun(_ context.Context, run *Run) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	run.ID = f.nextID
	f.nextID++
	cloned := *run
	f.runs[run.ID] = &cloned
	return nil
}

func (f *fakeRepository) FinishRun(_ context.Context, run *Run) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	stored, ok := f.runs[run.ID]
	if !ok {
		return apperrors.NotFound("run not found")
	}
	stored.Status = run.Status
	stored.DocumentsSeen = run.DocumentsSeen
	stored.Created = run.Created
	stored.Updated = run.Updated
	stored.Unchanged = run.Unchanged
	stored.Skipped = run.Skipped
	stored.ErrorSummary = run.ErrorSummary
	finished := time.Now().UTC()
	stored.FinishedAt = &finished
	return nil
}

func (f *fakeRepository) FindRun(_ context.Context, id int64) (*Run, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	run, ok := f.runs[id]
	if !ok {
		return nil, apperrors.NotFound("run not found")
	}
	cloned := *run
	return &cloned, nil
}

func (f *fakeRepository) ListRuns(context.Context, int, int) ([]Run, int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]Run, 0, len(f.runs))
	for _, run := range f.runs {
		out = append(out, *run)
	}
	return out, int64(len(out)), nil
}

func (f *fakeRepository) CreateItem(_ context.Context, item *RunItem) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	item.ID = f.nextID
	f.nextID++
	f.items = append(f.items, *item)
	return nil
}

func (f *fakeRepository) ListItems(_ context.Context, runID int64) ([]RunItem, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []RunItem
	for _, item := range f.items {
		if item.IngestionRunID == runID {
			out = append(out, item)
		}
	}
	return out, nil
}

func (f *fakeRepository) ListRecentRuns(context.Context, int) ([]Run, error) {
	return nil, nil
}

func (f *fakeRepository) UpsertChapter(_ context.Context, _, _, _ string, chapterNumber int, _ string) (int64, error) {
	return int64(chapterNumber), nil
}

func (f *fakeRepository) UpsertLesson(_ context.Context, chapterID int64, lessonNumber int, _ string, _, contentHash, _ string) (int64, string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	key := lessonKey(chapterID, lessonNumber)
	id, ok := f.lessons[key]
	if !ok {
		f.nextLessonID++
		f.lessons[key] = f.nextLessonID
		f.lessonHashes[key] = contentHash
		return f.nextLessonID, ItemCreated, nil
	}
	if f.lessonHashes[key] == contentHash {
		return id, ItemUnchanged, nil
	}
	f.lessonHashes[key] = contentHash
	return id, ItemUpdated, nil
}

func (f *fakeRepository) ReplaceSections(_ context.Context, lessonID int64, sections []SectionRow) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.sectionCounts[lessonID] = len(sections)
	f.sectionWrites++
	return nil
}

// sectionWriteCount reports how many times sections were rewritten, so a test can
// prove a re-ingest does not churn them.
func (f *fakeRepository) sectionWriteCount() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.sectionWrites
}

func (f *fakeRepository) FindSourceDocument(_ context.Context, externalRef string) (*SourceRow, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	row, ok := f.sources[externalRef]
	if !ok {
		return nil, apperrors.NotFound("source not found")
	}
	cloned := row
	return &cloned, nil
}

func (f *fakeRepository) UpsertSourceDocument(_ context.Context, row SourceRow) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	id, ok := f.sourceIDs[row.ExternalRef]
	if !ok {
		id = f.nextID
		f.nextID++
		f.sourceIDs[row.ExternalRef] = id
	}
	f.sources[row.ExternalRef] = row
	return id, nil
}

func (f *fakeRepository) MarkSourceIngested(context.Context, int64, time.Time) error { return nil }

// itemStatuses returns the status of every recorded run item.
func (f *fakeRepository) itemStatuses() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]string, 0, len(f.items))
	for _, item := range f.items {
		out = append(out, item.Status)
	}
	return out
}

// lessonCount returns how many distinct lessons were written.
func (f *fakeRepository) lessonCount() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.lessons)
}

func lessonKey(chapterID int64, number int) string {
	return string(rune(chapterID)) + "/" + string(rune(number))
}

// fakeTransactor runs work inline.
type fakeTransactor struct {
	repo Repository
}

func (t fakeTransactor) Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error {
	return fn(ctx, t.repo)
}

// stubParser returns a fixed document, or an error.
type stubParser struct {
	document ParsedDocument
	err      error
}

// Extensions reports the stub's handled extension so it satisfies Parser.
func (stubParser) Extensions() []string { return []string{".docx"} }

func (p stubParser) Parse(string, []byte) (ParsedDocument, error) {
	if p.err != nil {
		return ParsedDocument{}, p.err
	}
	return p.document, nil
}

// recordingEmbedder counts enqueued embeddings.
type recordingEmbedder struct {
	mu      sync.Mutex
	lessons []int64
}

func (e *recordingEmbedder) EnqueueLessonEmbedding(_ context.Context, lessonID int64) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.lessons = append(e.lessons, lessonID)
	return nil
}

func (e *recordingEmbedder) count() int {
	e.mu.Lock()
	defer e.mu.Unlock()
	return len(e.lessons)
}
