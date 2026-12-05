package ingestion

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// Repository is the persistence boundary for ingestion runs.
type Repository interface {
	CreateRun(ctx context.Context, run *Run) error
	FinishRun(ctx context.Context, run *Run) error
	FindRun(ctx context.Context, id int64) (*Run, error)
	ListRuns(ctx context.Context, page, perPage int) ([]Run, int64, error)
	CreateItem(ctx context.Context, item *RunItem) error
	ListItems(ctx context.Context, runID int64) ([]RunItem, error)
	ListRecentRuns(ctx context.Context, limit int) ([]Run, error)

	// Write-side catalog access is deliberately narrow: ingestion is the only
	// writer of chapters/lessons/sections from source documents.
	UpsertChapter(ctx context.Context, gradeCode, subjectCode, academicYear string, chapterNumber int, titleKm string) (int64, error)
	UpsertLesson(ctx context.Context, chapterID int64, lessonNumber int, titleKm, summaryKm, contentHash string, status string) (int64, string, error)
	ReplaceSections(ctx context.Context, lessonID int64, sections []SectionRow) error
	FindSourceDocument(ctx context.Context, externalRef string) (*SourceRow, error)
	UpsertSourceDocument(ctx context.Context, row SourceRow) (int64, error)
	MarkSourceIngested(ctx context.Context, id int64, at time.Time) error

	// WithTx returns a repository bound to tx so one document commits atomically.
	WithTx(tx *gorm.DB) Repository
}

// SourceRow is the ingestion view of a source document.
type SourceRow struct {
	ID          int64
	ExternalRef string
	Title       string
	MimeType    string
	ContentHash string
}

// SectionRow is a section to persist.
type SectionRow struct {
	Type      string
	HeadingKm *string
	BodyKm    string
	SortOrder int
}

// NewRepository builds the GORM-backed ingestion repository.
func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

type repository struct {
	db *gorm.DB
}

// WithTx returns a repository bound to tx.
func (r *repository) WithTx(tx *gorm.DB) Repository {
	if tx == nil {
		return r
	}
	return &repository{db: tx}
}

func (r *repository) CreateRun(ctx context.Context, run *Run) error {
	if err := r.db.WithContext(ctx).Create(run).Error; err != nil {
		return fmt.Errorf("ingestion: create run: %w", err)
	}
	return nil
}

func (r *repository) FinishRun(ctx context.Context, run *Run) error {
	err := r.db.WithContext(ctx).Model(&Run{}).Where("id = ?", run.ID).
		Updates(map[string]any{
			"finished_at":    run.FinishedAt,
			"status":         run.Status,
			"documents_seen": run.DocumentsSeen,
			"created":        run.Created,
			"updated":        run.Updated,
			"unchanged":      run.Unchanged,
			"skipped":        run.Skipped,
			"error_summary":  run.ErrorSummary,
			"updated_at":     gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("ingestion: finish run %d: %w", run.ID, err)
	}
	return nil
}

func (r *repository) FindRun(ctx context.Context, id int64) (*Run, error) {
	var run Run
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&run).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperrors.NotFound("ingestion run not found")
		}
		return nil, fmt.Errorf("ingestion: find run: %w", err)
	}
	return &run, nil
}

func (r *repository) ListRuns(ctx context.Context, page, perPage int) ([]Run, int64, error) {
	query := r.db.WithContext(ctx).Model(&Run{})
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("ingestion: count runs: %w", err)
	}
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}
	var runs []Run
	err := query.Order("id DESC").Offset((page - 1) * perPage).Limit(perPage).Find(&runs).Error
	if err != nil {
		return nil, 0, fmt.Errorf("ingestion: list runs: %w", err)
	}
	return runs, total, nil
}

func (r *repository) CreateItem(ctx context.Context, item *RunItem) error {
	if err := r.db.WithContext(ctx).Create(item).Error; err != nil {
		return fmt.Errorf("ingestion: create run item: %w", err)
	}
	return nil
}

func (r *repository) ListItems(ctx context.Context, runID int64) ([]RunItem, error) {
	var items []RunItem
	if err := r.db.WithContext(ctx).Where("ingestion_run_id = ?", runID).Order("id ASC").Find(&items).Error; err != nil {
		return nil, fmt.Errorf("ingestion: list run items: %w", err)
	}
	return items, nil
}

func (r *repository) ListRecentRuns(ctx context.Context, limit int) ([]Run, error) {
	if limit <= 0 {
		limit = 10
	}
	var runs []Run
	if err := r.db.WithContext(ctx).Order("id DESC").Limit(limit).Find(&runs).Error; err != nil {
		return nil, fmt.Errorf("ingestion: list recent runs: %w", err)
	}
	return runs, nil
}

// UpsertChapter finds or creates the chapter for a grade/subject/year.
func (r *repository) UpsertChapter(ctx context.Context, gradeCode, subjectCode, academicYear string, chapterNumber int, titleKm string) (int64, error) {
	var gradeID int64
	if err := r.db.WithContext(ctx).Raw(`SELECT id FROM grades WHERE code = ?`, gradeCode).Scan(&gradeID).Error; err != nil {
		return 0, fmt.Errorf("ingestion: resolve grade: %w", err)
	}
	if gradeID == 0 {
		return 0, apperrors.Validation("unknown grade %q", gradeCode)
	}
	var subjectID int64
	if err := r.db.WithContext(ctx).Raw(`SELECT id FROM subjects WHERE code = ?`, subjectCode).Scan(&subjectID).Error; err != nil {
		return 0, fmt.Errorf("ingestion: resolve subject: %w", err)
	}
	if subjectID == 0 {
		return 0, apperrors.Validation("unknown subject %q", subjectCode)
	}

	var curriculumID int64
	if err := r.db.WithContext(ctx).Raw(`
		INSERT INTO curricula (grade_id, subject_id, academic_year, created_at, updated_at)
		VALUES (?, ?, ?, now(), now())
		ON CONFLICT (grade_id, subject_id, academic_year) DO UPDATE SET updated_at = now()
		RETURNING id`, gradeID, subjectID, academicYear).Scan(&curriculumID).Error; err != nil {
		return 0, fmt.Errorf("ingestion: upsert curriculum: %w", err)
	}

	var chapterID int64
	if err := r.db.WithContext(ctx).Raw(`
		INSERT INTO chapters (curriculum_id, number, title_km, sort_order, created_at, updated_at)
		VALUES (?, ?, ?, ?, now(), now())
		ON CONFLICT (curriculum_id, number) DO UPDATE SET title_km = EXCLUDED.title_km, updated_at = now()
		RETURNING id`, curriculumID, chapterNumber, titleKm, chapterNumber).Scan(&chapterID).Error; err != nil {
		return 0, fmt.Errorf("ingestion: upsert chapter: %w", err)
	}
	return chapterID, nil
}

// UpsertLesson creates or updates a lesson and reports the outcome as one of
// ItemCreated, ItemUpdated or ItemUnchanged.
//
// The decision is driven by content_hash rather than by "the document was seen":
// an identical hash means the source produced byte-identical normalized content,
// so the row is left completely untouched. That preserves the review state and,
// because the caller then skips ReplaceSections, keeps lesson_sections ids
// stable so lesson_chunks keeps pointing at the same rows instead of being
// rebuilt and re-embedded on every run.
func (r *repository) UpsertLesson(ctx context.Context, chapterID int64, lessonNumber int, titleKm, summaryKm, contentHash, status string) (int64, string, error) {
	var existing struct {
		ID          int64  `gorm:"column:id"`
		ContentHash string `gorm:"column:content_hash"`
	}
	if err := r.db.WithContext(ctx).Raw(
		`SELECT id, content_hash FROM lessons WHERE chapter_id = ? AND number = ?`,
		chapterID, lessonNumber).Scan(&existing).Error; err != nil {
		return 0, "", fmt.Errorf("ingestion: find lesson: %w", err)
	}

	switch {
	case existing.ID == 0:
		var lessonID int64
		err := r.db.WithContext(ctx).Raw(`
			INSERT INTO lessons (chapter_id, number, title_km, summary_km, content_hash, status, sort_order, created_at, updated_at)
			VALUES (?, ?, ?, NULLIF(?, ''), ?, ?, ?, now(), now())
			RETURNING id`, chapterID, lessonNumber, titleKm, summaryKm, contentHash, status, lessonNumber).Scan(&lessonID).Error
		if err != nil {
			return 0, "", fmt.Errorf("ingestion: create lesson: %w", err)
		}
		return lessonID, ItemCreated, nil

	case existing.ContentHash == contentHash:
		return existing.ID, ItemUnchanged, nil

	default:
		// Content changed: refresh the derived text. The status is intentionally
		// not touched here, so a published lesson stays published and a staff
		// decision is never silently reverted by a re-ingest.
		err := r.db.WithContext(ctx).Exec(`
			UPDATE lessons SET title_km = ?, summary_km = NULLIF(?, ''), content_hash = ?, updated_at = now()
			WHERE id = ?`, titleKm, summaryKm, contentHash, existing.ID).Error
		if err != nil {
			return 0, "", fmt.Errorf("ingestion: update lesson: %w", err)
		}
		return existing.ID, ItemUpdated, nil
	}
}

func (r *repository) ReplaceSections(ctx context.Context, lessonID int64, sections []SectionRow) error {
	if err := r.db.WithContext(ctx).Exec(`DELETE FROM lesson_sections WHERE lesson_id = ?`, lessonID).Error; err != nil {
		return fmt.Errorf("ingestion: clear lesson sections: %w", err)
	}
	for _, section := range sections {
		if err := r.db.WithContext(ctx).Exec(`
			INSERT INTO lesson_sections (lesson_id, type, heading_km, body_km, sort_order, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, now(), now())`,
			lessonID, section.Type, section.HeadingKm, section.BodyKm, section.SortOrder).Error; err != nil {
			return fmt.Errorf("ingestion: insert lesson section: %w", err)
		}
	}
	return nil
}

func (r *repository) FindSourceDocument(ctx context.Context, externalRef string) (*SourceRow, error) {
	var row SourceRow
	err := r.db.WithContext(ctx).Raw(`
		SELECT id, external_ref, title, mime_type, content_hash
		FROM source_documents WHERE external_ref = ?`, externalRef).Scan(&row).Error
	if err != nil {
		return nil, fmt.Errorf("ingestion: find source document: %w", err)
	}
	if row.ID == 0 {
		return nil, apperrors.NotFound("source document not found")
	}
	return &row, nil
}

func (r *repository) UpsertSourceDocument(ctx context.Context, row SourceRow) (int64, error) {
	var id int64
	err := r.db.WithContext(ctx).Raw(`
		INSERT INTO source_documents (external_ref, title, mime_type, content_hash, created_at, updated_at)
		VALUES (?, ?, ?, ?, now(), now())
		ON CONFLICT (external_ref) DO UPDATE
		SET title = EXCLUDED.title, mime_type = EXCLUDED.mime_type,
		    content_hash = EXCLUDED.content_hash, updated_at = now()
		RETURNING id`, row.ExternalRef, row.Title, row.MimeType, row.ContentHash).Scan(&id).Error
	if err != nil {
		return 0, fmt.Errorf("ingestion: upsert source document: %w", err)
	}
	return id, nil
}

func (r *repository) MarkSourceIngested(ctx context.Context, id int64, at time.Time) error {
	if err := r.db.WithContext(ctx).Exec(
		`UPDATE source_documents SET last_ingested_at = ?, updated_at = now() WHERE id = ?`, at, id).Error; err != nil {
		return fmt.Errorf("ingestion: mark source ingested: %w", err)
	}
	return nil
}

// GormTransactor adapts *gorm.DB to the Transactor contract.
type GormTransactor struct {
	DB   *gorm.DB
	Repo Repository
}
