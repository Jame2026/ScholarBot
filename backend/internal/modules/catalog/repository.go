package catalog

import (
	"context"
	"errors"
	"fmt"

	"gorm.io/gorm"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

// LessonFilter narrows a lesson listing for students or staff.
type LessonFilter struct {
	GradeID   *int64
	SubjectID *int64
	ChapterID *int64
	Status    string
	Search    string
	Public    bool
	Page      int
	PerPage   int
}

// Repository is the persistence boundary for the catalog.
type Repository interface {
	ListGrades(ctx context.Context) ([]Grade, error)
	FindGrade(ctx context.Context, id int64) (*Grade, error)
	FindGradeByCode(ctx context.Context, code string) (*Grade, error)

	ListSubjects(ctx context.Context) ([]Subject, error)
	FindSubject(ctx context.Context, id int64) (*Subject, error)

	FindCurriculum(ctx context.Context, gradeID, subjectID int64) (*Curriculum, error)
	ListChapters(ctx context.Context, curriculumID int64) ([]Chapter, error)
	FindChapter(ctx context.Context, id int64) (*Chapter, error)

	ListLessons(ctx context.Context, filter LessonFilter) ([]Lesson, int64, error)
	FindLesson(ctx context.Context, id int64) (*Lesson, error)
	ListSections(ctx context.Context, lessonID int64) ([]LessonSection, error)

	CreateLesson(ctx context.Context, lesson *Lesson) error
	UpdateLessonStatus(ctx context.Context, id int64, status string) error
	UpdateLesson(ctx context.Context, lesson *Lesson) error
	ReplaceSections(ctx context.Context, lessonID int64, sections []LessonSection) error

	ScopeForChapter(ctx context.Context, chapterID int64) (ChapterScope, error)
	CountPublishedLessons(ctx context.Context) (int64, error)
	CountDraftLessons(ctx context.Context) (int64, error)
}

// NewRepository builds the GORM-backed catalog repository.
func NewRepository(db *gorm.DB) Repository { return &repository{db: db} }

type repository struct {
	db *gorm.DB
}

func (r *repository) ListGrades(ctx context.Context) ([]Grade, error) {
	var grades []Grade
	if err := r.db.WithContext(ctx).Order("sort_order ASC, id ASC").Find(&grades).Error; err != nil {
		return nil, fmt.Errorf("catalog: list grades: %w", err)
	}
	return grades, nil
}

func (r *repository) FindGrade(ctx context.Context, id int64) (*Grade, error) {
	var grade Grade
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&grade).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("grade not found")
	}
	if err != nil {
		return nil, fmt.Errorf("catalog: find grade: %w", err)
	}
	return &grade, nil
}

func (r *repository) FindGradeByCode(ctx context.Context, code string) (*Grade, error) {
	var grade Grade
	err := r.db.WithContext(ctx).Where("code = ?", code).Take(&grade).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("grade not found")
	}
	if err != nil {
		return nil, fmt.Errorf("catalog: find grade by code: %w", err)
	}
	return &grade, nil
}

func (r *repository) ListSubjects(ctx context.Context) ([]Subject, error) {
	var subjects []Subject
	if err := r.db.WithContext(ctx).Order("sort_order ASC, id ASC").Find(&subjects).Error; err != nil {
		return nil, fmt.Errorf("catalog: list subjects: %w", err)
	}
	return subjects, nil
}

func (r *repository) FindSubject(ctx context.Context, id int64) (*Subject, error) {
	var subject Subject
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&subject).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("subject not found")
	}
	if err != nil {
		return nil, fmt.Errorf("catalog: find subject: %w", err)
	}
	return &subject, nil
}

func (r *repository) FindCurriculum(ctx context.Context, gradeID, subjectID int64) (*Curriculum, error) {
	var curriculum Curriculum
	err := r.db.WithContext(ctx).
		Where("grade_id = ? AND subject_id = ?", gradeID, subjectID).
		Order("academic_year DESC").
		Take(&curriculum).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("curriculum not found")
	}
	if err != nil {
		return nil, fmt.Errorf("catalog: find curriculum: %w", err)
	}
	return &curriculum, nil
}

func (r *repository) ListChapters(ctx context.Context, curriculumID int64) ([]Chapter, error) {
	var chapters []Chapter
	err := r.db.WithContext(ctx).Where("curriculum_id = ?", curriculumID).
		Order("sort_order ASC, number ASC").Find(&chapters).Error
	if err != nil {
		return nil, fmt.Errorf("catalog: list chapters: %w", err)
	}
	return chapters, nil
}

func (r *repository) FindChapter(ctx context.Context, id int64) (*Chapter, error) {
	var chapter Chapter
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&chapter).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("chapter not found")
	}
	if err != nil {
		return nil, fmt.Errorf("catalog: find chapter: %w", err)
	}
	return &chapter, nil
}

func (r *repository) ListLessons(ctx context.Context, filter LessonFilter) ([]Lesson, int64, error) {
	query := r.db.WithContext(ctx).Model(&Lesson{})
	if filter.Public {
		query = query.Where("status = ?", StatusPublished)
	}
	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}
	if filter.ChapterID != nil {
		query = query.Where("chapter_id = ?", *filter.ChapterID)
	}
	if filter.GradeID != nil || filter.SubjectID != nil {
		query = query.Joins("JOIN chapters ch ON ch.id = lessons.chapter_id").
			Joins("JOIN curricula cu ON cu.id = ch.curriculum_id")
		if filter.GradeID != nil {
			query = query.Where("cu.grade_id = ?", *filter.GradeID)
		}
		if filter.SubjectID != nil {
			query = query.Where("cu.subject_id = ?", *filter.SubjectID)
		}
	}
	if filter.Search != "" {
		query = query.Where("lessons.title_km ILIKE ?", "%"+filter.Search+"%")
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("catalog: count lessons: %w", err)
	}

	page, perPage := filter.Page, filter.PerPage
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 20
	}

	var lessons []Lesson
	err := query.Order("lessons.sort_order ASC, lessons.number ASC").
		Offset((page - 1) * perPage).Limit(perPage).Find(&lessons).Error
	if err != nil {
		return nil, 0, fmt.Errorf("catalog: list lessons: %w", err)
	}
	return lessons, total, nil
}

func (r *repository) FindLesson(ctx context.Context, id int64) (*Lesson, error) {
	var lesson Lesson
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&lesson).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, apperrors.NotFound("lesson not found")
	}
	if err != nil {
		return nil, fmt.Errorf("catalog: find lesson: %w", err)
	}
	return &lesson, nil
}

func (r *repository) ListSections(ctx context.Context, lessonID int64) ([]LessonSection, error) {
	var sections []LessonSection
	err := r.db.WithContext(ctx).Where("lesson_id = ?", lessonID).
		Order("sort_order ASC, id ASC").Find(&sections).Error
	if err != nil {
		return nil, fmt.Errorf("catalog: list lesson sections: %w", err)
	}
	return sections, nil
}

func (r *repository) CreateLesson(ctx context.Context, lesson *Lesson) error {
	if err := r.db.WithContext(ctx).Create(lesson).Error; err != nil {
		return fmt.Errorf("catalog: create lesson: %w", err)
	}
	return nil
}

func (r *repository) UpdateLesson(ctx context.Context, lesson *Lesson) error {
	err := r.db.WithContext(ctx).Model(&Lesson{}).Where("id = ?", lesson.ID).
		Updates(map[string]any{
			"number":       lesson.Number,
			"title_km":     lesson.TitleKm,
			"summary_km":   lesson.SummaryKm,
			"content_hash": lesson.ContentHash,
			"sort_order":   lesson.SortOrder,
			"updated_at":   gorm.Expr("now()"),
		}).Error
	if err != nil {
		return fmt.Errorf("catalog: update lesson %d: %w", lesson.ID, err)
	}
	return nil
}

func (r *repository) UpdateLessonStatus(ctx context.Context, id int64, status string) error {
	err := r.db.WithContext(ctx).Model(&Lesson{}).Where("id = ?", id).
		Updates(map[string]any{"status": status, "updated_at": gorm.Expr("now()")}).Error
	if err != nil {
		return fmt.Errorf("catalog: update lesson status %d: %w", id, err)
	}
	return nil
}

func (r *repository) ReplaceSections(ctx context.Context, lessonID int64, sections []LessonSection) error {
	if err := r.db.WithContext(ctx).Where("lesson_id = ?", lessonID).Delete(&LessonSection{}).Error; err != nil {
		return fmt.Errorf("catalog: delete lesson sections: %w", err)
	}
	for i := range sections {
		sections[i].LessonID = lessonID
	}
	if len(sections) == 0 {
		return nil
	}
	if err := r.db.WithContext(ctx).Create(&sections).Error; err != nil {
		return fmt.Errorf("catalog: create lesson sections: %w", err)
	}
	return nil
}

// ChapterScope is the grade and subject a chapter belongs to.
type ChapterScope struct {
	GradeID   int64
	SubjectID int64
}

// ScopeForChapter resolves a chapter's curriculum scope through its joins.
func (r *repository) ScopeForChapter(ctx context.Context, chapterID int64) (ChapterScope, error) {
	var scope struct {
		GradeID   int64 `gorm:"column:grade_id"`
		SubjectID int64 `gorm:"column:subject_id"`
	}
	err := r.db.WithContext(ctx).Raw(`
		SELECT cu.grade_id, cu.subject_id
		FROM chapters ch JOIN curricula cu ON cu.id = ch.curriculum_id
		WHERE ch.id = ?`, chapterID).Scan(&scope).Error
	if err != nil {
		return ChapterScope{}, fmt.Errorf("catalog: resolve chapter scope: %w", err)
	}
	if scope.GradeID == 0 || scope.SubjectID == 0 {
		return ChapterScope{}, apperrors.NotFound("chapter not found")
	}
	return ChapterScope{GradeID: scope.GradeID, SubjectID: scope.SubjectID}, nil
}

func (r *repository) CountPublishedLessons(ctx context.Context) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&Lesson{}).Where("status = ?", StatusPublished).Count(&total).Error; err != nil {
		return 0, fmt.Errorf("catalog: count published lessons: %w", err)
	}
	return total, nil
}

func (r *repository) CountDraftLessons(ctx context.Context) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&Lesson{}).Where("status = ?", StatusDraft).Count(&total).Error; err != nil {
		return 0, fmt.Errorf("catalog: count draft lessons: %w", err)
	}
	return total, nil
}
