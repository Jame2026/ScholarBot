package ingestion

import "time"

// Run status values mirror the ingestion_runs.status check constraint.
const (
	StatusRunning   = "running"
	StatusCompleted = "completed"
	StatusPartial   = "partial"
	StatusFailed    = "failed"
)

// Item status values mirror the ingestion_run_items.status check constraint.
//
// ItemUnchanged is deliberately distinct from ItemSkipped: "unchanged" is the
// healthy outcome of re-ingesting an unmodified document, while "skipped" means
// the document could not be read or mapped and must be reviewed by a human.
const (
	ItemCreated   = "created"
	ItemUpdated   = "updated"
	ItemUnchanged = "unchanged"
	ItemSkipped   = "skipped"
	ItemFailed    = "failed"
)

// Lesson publish states used when writing ingested content. Draft is the
// default: new content waits for review unless auto-publish is enabled.
const (
	StatusDraft     = "draft"
	StatusPublished = "published"
)

// Run is one ingestion pass over the configured sources.
type Run struct {
	ID            int64      `gorm:"column:id;primaryKey;autoIncrement"`
	StartedAt     time.Time  `gorm:"column:started_at;not null;default:now()"`
	FinishedAt    *time.Time `gorm:"column:finished_at"`
	Status        string     `gorm:"column:status;not null;default:running"`
	DocumentsSeen int        `gorm:"column:documents_seen;not null;default:0"`
	Created       int        `gorm:"column:created;not null;default:0"`
	Updated       int        `gorm:"column:updated;not null;default:0"`
	Unchanged     int        `gorm:"column:unchanged;not null;default:0"`
	Skipped       int        `gorm:"column:skipped;not null;default:0"`
	ErrorSummary  *string    `gorm:"column:error_summary"`
	CreatedAt     time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt     time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Run) TableName() string { return "ingestion_runs" }

// RunItem records the outcome for one source document inside a run.
type RunItem struct {
	ID               int64     `gorm:"column:id;primaryKey;autoIncrement"`
	IngestionRunID   int64     `gorm:"column:ingestion_run_id;not null"`
	SourceDocumentID *int64    `gorm:"column:source_document_id"`
	Status           string    `gorm:"column:status;not null"`
	Message          *string   `gorm:"column:message"`
	CreatedAt        time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt        time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (RunItem) TableName() string { return "ingestion_run_items" }

// Section types mirror the lesson_sections.type check constraint. They are
// redefined here because ingestion builds sections before the catalog stores
// them; a test keeps them in sync with the catalog values.
const (
	SectionText     = "text"
	SectionExample  = "example"
	SectionExercise = "exercise"
	SectionSummary  = "summary"
)

// ParsedSection is one structured content block produced by a parser.
type ParsedSection struct {
	Type      string
	HeadingKm string
	BodyKm    string
}

// ParsedLesson is one lesson produced by a parser, already normalized to NFC.
type ParsedLesson struct {
	ChapterNumber int
	ChapterTitle  string
	LessonNumber  int
	Title         string
	Summary       string
	Sections      []ParsedSection
}

// ParsedDocument is the pure output of a parser for one source file.
type ParsedDocument struct {
	Title   string
	Lessons []ParsedLesson
}
