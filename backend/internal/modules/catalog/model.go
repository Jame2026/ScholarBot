package catalog

import "time"

// Lesson status values mirror the lessons.status check constraint.
const (
	StatusDraft     = "draft"
	StatusPublished = "published"
)

// Section types mirror the lesson_sections.type check constraint.
const (
	SectionText     = "text"
	SectionExample  = "example"
	SectionExercise = "exercise"
	SectionSummary  = "summary"
)

// Grade is a school grade (e.g. grade 12).
type Grade struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	Code      string    `gorm:"column:code;not null;uniqueIndex"`
	NameKm    string    `gorm:"column:name_km;not null"`
	NameEn    string    `gorm:"column:name_en;not null"`
	SortOrder int       `gorm:"column:sort_order;not null;default:0"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Grade) TableName() string { return "grades" }

// Subject is a school subject (e.g. chemistry).
type Subject struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	Code      string    `gorm:"column:code;not null;uniqueIndex"`
	NameKm    string    `gorm:"column:name_km;not null"`
	NameEn    string    `gorm:"column:name_en;not null"`
	SortOrder int       `gorm:"column:sort_order;not null;default:0"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Subject) TableName() string { return "subjects" }

// Curriculum is one grade+subject pair for an academic year.
type Curriculum struct {
	ID           int64     `gorm:"column:id;primaryKey;autoIncrement"`
	GradeID      int64     `gorm:"column:grade_id;not null"`
	SubjectID    int64     `gorm:"column:subject_id;not null"`
	AcademicYear string    `gorm:"column:academic_year;not null"`
	CreatedAt    time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt    time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Curriculum) TableName() string { return "curricula" }

// Chapter groups lessons inside a curriculum.
type Chapter struct {
	ID           int64     `gorm:"column:id;primaryKey;autoIncrement"`
	CurriculumID int64     `gorm:"column:curriculum_id;not null"`
	Number       int       `gorm:"column:number;not null"`
	TitleKm      string    `gorm:"column:title_km;not null"`
	TitleEn      *string   `gorm:"column:title_en"`
	SortOrder    int       `gorm:"column:sort_order;not null;default:0"`
	CreatedAt    time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt    time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Chapter) TableName() string { return "chapters" }

// Lesson is a single Khmer lesson. Content is served only when published.
type Lesson struct {
	ID               int64     `gorm:"column:id;primaryKey;autoIncrement"`
	ChapterID        int64     `gorm:"column:chapter_id;not null"`
	Number           int       `gorm:"column:number;not null"`
	TitleKm          string    `gorm:"column:title_km;not null"`
	SummaryKm        *string   `gorm:"column:summary_km"`
	SourceDocumentID *int64    `gorm:"column:source_document_id"`
	ContentHash      string    `gorm:"column:content_hash;not null;default:''"`
	Status           string    `gorm:"column:status;not null;default:draft"`
	SortOrder        int       `gorm:"column:sort_order;not null;default:0"`
	CreatedAt        time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt        time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (Lesson) TableName() string { return "lessons" }

// IsPublished reports whether the lesson is visible to students.
func (l *Lesson) IsPublished() bool { return l.Status == StatusPublished }

// LessonSection is one ordered block of lesson content. Structured sections are
// the only content format served to clients; raw HTML is never stored.
type LessonSection struct {
	ID        int64     `gorm:"column:id;primaryKey;autoIncrement"`
	LessonID  int64     `gorm:"column:lesson_id;not null"`
	Type      string    `gorm:"column:type;not null"`
	HeadingKm *string   `gorm:"column:heading_km"`
	BodyKm    string    `gorm:"column:body_km;not null"`
	SortOrder int       `gorm:"column:sort_order;not null;default:0"`
	CreatedAt time.Time `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt time.Time `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (LessonSection) TableName() string { return "lesson_sections" }

// SourceDocument is an ingested source file.
type SourceDocument struct {
	ID             int64      `gorm:"column:id;primaryKey;autoIncrement"`
	ExternalRef    string     `gorm:"column:external_ref;not null;uniqueIndex"`
	Title          string     `gorm:"column:title;not null"`
	MimeType       string     `gorm:"column:mime_type;not null"`
	ContentHash    string     `gorm:"column:content_hash;not null"`
	LastIngestedAt *time.Time `gorm:"column:last_ingested_at"`
	CreatedAt      time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt      time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (SourceDocument) TableName() string { return "source_documents" }
