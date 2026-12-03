package ingestion

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/db"
	"github.com/Jame2026/ScholarBot/internal/platform/storage"
	"github.com/Jame2026/ScholarBot/internal/support/hashing"
	"github.com/Jame2026/ScholarBot/internal/support/khmer"
)

// Parser turns source bytes into lessons.
type Parser interface {
	Parse(filename string, content []byte) (ParsedDocument, error)
}

// ParserResolver picks a parser for a filename.
type ParserResolver interface {
	For(filename string) (interface {
		Parse(filename string, content []byte) (ParsedDocument, error)
	}, error)
}

// EmbeddingSink receives lessons whose content changed, so the AI module can
// chunk and embed them. Ingestion never embeds directly.
type EmbeddingSink interface {
	EnqueueLessonEmbedding(ctx context.Context, lessonID int64) error
}

// RunInput is one ingestion invocation.
type RunInput struct {
	GradeCode    string
	SubjectCode  string
	AcademicYear string
	SourceDir    string
}

// RunResult summarises an ingestion pass.
type RunResult struct {
	RunID         int64
	Status        string
	DocumentsSeen int
	Created       int
	Updated       int
	// Unchanged counts lessons whose content hash matched the stored one. It is a
	// success outcome, not a skip: a re-run of an unmodified corpus reports
	// Unchanged and nothing else.
	Unchanged int
	Skipped   int
	Errors    []string
}

// Service is the ingestion use-case boundary.
type Service interface {
	Run(ctx context.Context, in RunInput) (*RunResult, error)
	RunForFile(ctx context.Context, in RunInput, filename string, content []byte) (*RunResult, error)
	GetRun(ctx context.Context, id int64) (*Run, []RunItem, error)
	ListRuns(ctx context.Context, page, perPage int) ([]Run, int64, error)
	RecentRuns(ctx context.Context, limit int) ([]Run, error)
}

// Config carries ingestion tuning.
type Config struct {
	AutoPublish bool
}

// FileParser is the narrow parser contract ingestion needs. It is exported so the
// wiring layer can resolve a parser without depending on parser internals.
type FileParser interface {
	Parse(filename string, content []byte) (ParsedDocument, error)
}

// NewService wires the ingestion service.
func NewService(
	repo Repository,
	transactor Transactor,
	resolver func(filename string) (FileParser, error),
	embedder EmbeddingSink,
	cfg Config,
	clk clock.Clock,
	log *slog.Logger,
) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{
		repo:     repo,
		tx:       transactor,
		resolver: resolver,
		embedder: embedder,
		cfg:      cfg,
		clk:      clk,
		log:      log,
	}
}

// Transactor runs a unit of work against a transaction-bound repository.
type Transactor interface {
	Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error
}

// GormTransactor adapts *gorm.DB to the Transactor contract.
type GormTransactor struct {
	DB   *gorm.DB
	Repo Repository
}

// Transact runs fn in a transaction when a database is configured.
func (t GormTransactor) Transact(ctx context.Context, fn func(ctx context.Context, repo Repository) error) error {
	if t.DB == nil {
		return fn(ctx, t.Repo)
	}
	return db.InTx(ctx, t.DB, func(tx *gorm.DB) error {
		return fn(ctx, t.Repo.WithTx(tx))
	})
}

type service struct {
	repo     Repository
	tx       Transactor
	resolver func(filename string) (FileParser, error)
	embedder EmbeddingSink
	cfg      Config
	clk      clock.Clock
	log      *slog.Logger
}

// Run ingests every supported document in the source directory.
func (s *service) Run(ctx context.Context, in RunInput) (*RunResult, error) {
	sourceDir := in.SourceDir
	if sourceDir == "" {
		return nil, apperrors.Validation("source directory is required")
	}
	entries, err := os.ReadDir(sourceDir)
	if err != nil {
		return nil, apperrors.Validation("cannot read source directory %s", sourceDir).
			WithCause(err)
	}

	run := &Run{StartedAt: s.clk.Now(), Status: StatusRunning}
	if err := s.repo.CreateRun(ctx, run); err != nil {
		return nil, err
	}
	result := &RunResult{RunID: run.ID, Status: StatusRunning}

	for _, entry := range entries {
		if entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		if _, resolveErr := s.resolver(entry.Name()); resolveErr != nil {
			continue // Unsupported format: not an error, just not a source.
		}
		result.DocumentsSeen++

		raw, readErr := os.ReadFile(filepath.Join(sourceDir, entry.Name()))
		if readErr != nil {
			result.Skipped++
			result.Errors = append(result.Errors, fmt.Sprintf("%s: unreadable (%v)", entry.Name(), readErr))
			s.recordItem(ctx, run.ID, nil, ItemSkipped, "unreadable file")
			continue
		}
		created, updated, unchanged, skipped, skipReason, docErr := s.ingestDocument(ctx, run.ID, in, entry.Name(), raw)
		result.Created += created
		result.Updated += updated
		result.Unchanged += unchanged
		result.Skipped += skipped
		if docErr != nil {
			result.Errors = append(result.Errors, fmt.Sprintf("%s: %v", entry.Name(), docErr))
		} else if skipReason != nil {
			result.Errors = append(result.Errors, fmt.Sprintf("%s: %v", entry.Name(), skipReason))
		}
	}

	// A run is completed when nothing failed, partial when some documents were
	// skipped or failed.
	switch {
	case len(result.Errors) == 0:
		result.Status = StatusCompleted
	case result.Created+result.Updated == 0:
		result.Status = StatusFailed
	default:
		result.Status = StatusPartial
	}

	finishedAt := s.clk.Now()
	run.FinishedAt = &finishedAt
	run.Status = result.Status
	run.DocumentsSeen = result.DocumentsSeen
	run.Created = result.Created
	run.Updated = result.Updated
	run.Unchanged = result.Unchanged
	run.Skipped = result.Skipped
	if len(result.Errors) > 0 {
		summary := strings.Join(result.Errors, "; ")
		if khmer.CountGraphemes(summary) > 500 {
			summary = khmer.TruncateEllipsis(summary, 500)
		}
		run.ErrorSummary = &summary
	}
	if err := s.repo.FinishRun(ctx, run); err != nil {
		return nil, err
	}

	s.log.InfoContext(ctx, "ingestion: run finished",
		slog.Int64("run_id", run.ID),
		slog.String("status", result.Status),
		slog.Int("created", result.Created),
		slog.Int("updated", result.Updated),
		slog.Int("unchanged", result.Unchanged),
		slog.Int("skipped", result.Skipped),
	)
	return result, nil
}

// RunForFile ingests a single uploaded document.
func (s *service) RunForFile(ctx context.Context, in RunInput, filename string, content []byte) (*RunResult, error) {
	run := &Run{StartedAt: s.clk.Now(), Status: StatusRunning, DocumentsSeen: 1}
	if err := s.repo.CreateRun(ctx, run); err != nil {
		return nil, err
	}

	created, updated, unchanged, skipped, skipReason, docErr := s.ingestDocument(ctx, run.ID, in, filename, content)
	result := &RunResult{
		RunID: run.ID, DocumentsSeen: 1,
		Created: created, Updated: updated, Unchanged: unchanged, Skipped: skipped,
	}
	if docErr != nil {
		result.Errors = append(result.Errors, docErr.Error())
	} else if skipReason != nil {
		result.Errors = append(result.Errors, skipReason.Error())
	}

	switch {
	case len(result.Errors) == 0:
		result.Status = StatusCompleted
	case created+updated == 0:
		result.Status = StatusFailed
	default:
		result.Status = StatusPartial
	}

	finishedAt := s.clk.Now()
	run.FinishedAt = &finishedAt
	run.Status = result.Status
	run.Created = created
	run.Updated = updated
	run.Unchanged = unchanged
	run.Skipped = skipped
	if len(result.Errors) > 0 {
		summary := strings.Join(result.Errors, "; ")
		run.ErrorSummary = &summary
	}
	if err := s.repo.FinishRun(ctx, run); err != nil {
		return nil, err
	}
	return result, nil
}

// ingestDocument parses one document and writes it in one transaction, per
// CONVENTIONS.md §11. A document that is unparseable, unsupported or empty is
// skipped with a reason and reported through skipReason so the run status can
// distinguish "nothing happened" from "everything succeeded".
//
// Re-ingesting an unmodified document is a no-op: lessons are matched by chapter
// and number, compared by content hash, and only rewritten when the hash moved.
func (s *service) ingestDocument(
	ctx context.Context,
	runID int64,
	in RunInput,
	filename string,
	content []byte,
) (created, updated, unchanged, skipped int, skipReason error, err error) {
	parser, parseErr := s.resolver(filename)
	if parseErr != nil {
		s.recordItem(ctx, runID, nil, ItemSkipped, parseErr.Error())
		return 0, 0, 0, 1, ErrUnsupportedDocument, nil
	}

	parsed, parseErr := parser.Parse(filename, content)
	if parseErr != nil {
		// An unreadable or ambiguous document is skipped with a reason, never
		// guessed at.
		s.recordItem(ctx, runID, nil, ItemSkipped, parseErr.Error())
		return 0, 0, 0, 1, parseErr, nil
	}
	if len(parsed.Lessons) == 0 {
		s.recordItem(ctx, runID, nil, ItemSkipped, "document has no lessons")
		return 0, 0, 0, 1, errors.New("document has no lessons"), nil
	}

	contentHash := hashing.SHA256HexBytes(content)
	status := StatusDraft
	if s.cfg.AutoPublish {
		status = "published"
	}

	var embeddingIDs []int64
	var itemStatus string
	writeErr := s.tx.Transact(ctx, func(txCtx context.Context, repo Repository) error {
		sourceID, upsertErr := repo.UpsertSourceDocument(txCtx, SourceRow{
			ExternalRef: filename,
			Title:       parsed.Title,
			MimeType:    mimeTypeFor(filename),
			ContentHash: contentHash,
		})
		if upsertErr != nil {
			return upsertErr
		}

		// Outcomes are accumulated locally and only published after the
		// transaction commits, so a rolled-back document never inflates the
		// run counters.
		var docCreated, docUpdated, docUnchanged int
		for _, lesson := range parsed.Lessons {
			if strings.TrimSpace(lesson.Title) == "" {
				continue
			}
			chapterID, chapterErr := repo.UpsertChapter(txCtx,
				in.GradeCode, in.SubjectCode, in.AcademicYear,
				lesson.ChapterNumber, lesson.ChapterTitle)
			if chapterErr != nil {
				return chapterErr
			}
			lessonHash := lessonContentHash(lesson)
			lessonID, outcome, lessonErr := repo.UpsertLesson(txCtx, chapterID,
				lesson.LessonNumber, lesson.Title, lesson.Summary, lessonHash, status)
			if lessonErr != nil {
				return lessonErr
			}

			if outcome == ItemUnchanged {
				// Identical content: leave the existing sections and their ids
				// alone. Rewriting them would orphan lesson_chunks rows and force
				// a needless re-embed.
				docUnchanged++
				continue
			}

			sections := make([]SectionRow, 0, len(lesson.Sections))
			for i, section := range lesson.Sections {
				row := SectionRow{Type: section.Type, BodyKm: section.BodyKm, SortOrder: i}
				if section.HeadingKm != "" {
					heading := section.HeadingKm
					row.HeadingKm = &heading
				}
				sections = append(sections, row)
			}
			if sectionErr := repo.ReplaceSections(txCtx, lessonID, sections); sectionErr != nil {
				return sectionErr
			}
			embeddingIDs = append(embeddingIDs, lessonID)
			if outcome == ItemCreated {
				docCreated++
			} else {
				docUpdated++
			}
		}

		// A document whose lessons were all unchanged records that explicitly,
		// so the admin list can tell a no-op re-run from a fresh import.
		itemStatus = documentItemStatus(docCreated, docUpdated, docUnchanged)

		if markErr := repo.MarkSourceIngested(txCtx, sourceID, s.clk.Now()); markErr != nil {
			return markErr
		}
		if itemErr := repo.CreateItem(txCtx, &RunItem{
			IngestionRunID:   runID,
			SourceDocumentID: &sourceID,
			Status:           itemStatus,
		}); itemErr != nil {
			return itemErr
		}

		created, updated, unchanged = docCreated, docUpdated, docUnchanged
		return nil
	})
	if writeErr != nil {
		s.recordItem(ctx, runID, nil, ItemFailed, writeErr.Error())
		return 0, 0, 0, 1, writeErr, writeErr
	}

	// Changed lessons are queued for embedding only after the transaction
	// commits, so the worker never embeds uncommitted content. Unchanged lessons
	// are absent from the list, which is what makes a re-run cheap.
	for _, lessonID := range embeddingIDs {
		if s.embedder == nil {
			break
		}
		if enqueueErr := s.embedder.EnqueueLessonEmbedding(ctx, lessonID); enqueueErr != nil {
			s.log.WarnContext(ctx, "ingestion: failed to enqueue embedding",
				slog.Int64("lesson_id", lessonID), slog.String("error", enqueueErr.Error()))
		}
	}
	return created, updated, unchanged, skipped, nil, nil
}

// documentItemStatus picks the single run-item status that describes a document.
// Created wins over updated, which wins over unchanged.
func documentItemStatus(created, updated, unchanged int) string {
	switch {
	case created > 0:
		return ItemCreated
	case updated > 0:
		return ItemUpdated
	default:
		return ItemUnchanged
	}
}

// recordItem writes an ingestion run item, logging (but not failing) on error.
func (s *service) recordItem(ctx context.Context, runID int64, sourceID *int64, status, message string) {
	item := &RunItem{IngestionRunID: runID, SourceDocumentID: sourceID, Status: status}
	if message != "" {
		item.Message = &message
	}
	if err := s.repo.CreateItem(ctx, item); err != nil {
		s.log.ErrorContext(ctx, "ingestion: failed to record run item", slog.String("error", err.Error()))
	}
}

// lessonContentHash hashes the lesson's normalized content so unchanged lessons
// are not re-embedded.
func lessonContentHash(lesson ParsedLesson) string {
	var builder strings.Builder
	builder.WriteString(lesson.Title)
	builder.WriteString("\x00")
	builder.WriteString(lesson.Summary)
	for _, section := range lesson.Sections {
		builder.WriteString("\x00")
		builder.WriteString(section.Type)
		builder.WriteString("\x00")
		builder.WriteString(section.BodyKm)
	}
	return hashing.SHA256Hex(builder.String())
}

// mimeTypeFor maps a filename to its MIME type.
func mimeTypeFor(filename string) string {
	switch strings.ToLower(filepath.Ext(filename)) {
	case ".docx":
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	case ".pdf":
		return "application/pdf"
	case ".txt":
		return "text/plain"
	default:
		return "application/octet-stream"
	}
}

// GetRun returns a run and its items.
func (s *service) GetRun(ctx context.Context, id int64) (*Run, []RunItem, error) {
	run, err := s.repo.FindRun(ctx, id)
	if err != nil {
		return nil, nil, err
	}
	items, err := s.repo.ListItems(ctx, id)
	if err != nil {
		return nil, nil, err
	}
	return run, items, nil
}

// ListRuns returns the admin run list.
func (s *service) ListRuns(ctx context.Context, page, perPage int) ([]Run, int64, error) {
	return s.repo.ListRuns(ctx, page, perPage)
}

// RecentRuns returns the most recent runs for the admin overview.
func (s *service) RecentRuns(ctx context.Context, limit int) ([]Run, error) {
	return s.repo.ListRecentRuns(ctx, limit)
}

// ErrUnsupportedDocument marks a file no parser handles.
var ErrUnsupportedDocument = errors.New("ingestion: unsupported document type")

// StorageReader is unused by the service but documents the storage dependency
// available to callers that stream uploaded documents.
var _ storage.Storage = nil
