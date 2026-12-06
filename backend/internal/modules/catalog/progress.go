package catalog

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
)

// LessonProgress is one student's reading record for one lesson. A lesson is
// done once CompletedAt is set; LastOpenedAt drives "continue reading".
type LessonProgress struct {
	ID           int64      `gorm:"column:id;primaryKey;autoIncrement"`
	UserID       int64      `gorm:"column:user_id;not null"`
	LessonID     int64      `gorm:"column:lesson_id;not null"`
	LastOpenedAt time.Time  `gorm:"column:last_opened_at;not null"`
	CompletedAt  *time.Time `gorm:"column:completed_at"`
	CreatedAt    time.Time  `gorm:"column:created_at;not null;default:now()"`
	UpdatedAt    time.Time  `gorm:"column:updated_at;not null;default:now()"`
}

// TableName pins the table name.
func (LessonProgress) TableName() string { return "lesson_progress" }

// IsCompleted reports whether the student marked the lesson done.
func (p *LessonProgress) IsCompleted() bool { return p.CompletedAt != nil }

// LessonScope places a lesson in its chapter, subject and grade.
type LessonScope struct {
	LessonID  int64
	ChapterID int64
	SubjectID int64
	GradeID   int64
	TitleKm   string
	Number    int
	Published bool
}

// SubjectProgress is x of y published lessons done in one subject.
type SubjectProgress struct {
	Subject   Subject
	Completed int
	Total     int
	Percent   int
}

// ProgressSummary is a student's progress across the lessons in scope.
type ProgressSummary struct {
	Completed int
	Total     int
	Percent   int
	Subjects  []SubjectProgress
	// Continue is the newest opened, unfinished lesson in scope; nil when there is none.
	Continue *ContinueLesson
	// CompletedLessonIDs lists the done lessons in scope, in curriculum order.
	CompletedLessonIDs []int64
}

// ContinueLesson is the lesson to resume, with the ids its reader route needs.
type ContinueLesson struct {
	LessonScope
	OpenedAt time.Time
}

// ProgressRepository is the persistence port for lesson progress.
type ProgressRepository interface {
	FindLesson(ctx context.Context, id int64) (*Lesson, error)
	ListSubjects(ctx context.Context) ([]Subject, error)
	// PublishedLessonScopes lists published lessons, limited to one grade when gradeID is set.
	PublishedLessonScopes(ctx context.Context, gradeID *int64) ([]LessonScope, error)
	ListProgress(ctx context.Context, userID int64) ([]LessonProgress, error)
	// FindProgress returns nil, nil when the student never opened the lesson.
	FindProgress(ctx context.Context, userID, lessonID int64) (*LessonProgress, error)
	SaveProgress(ctx context.Context, row *LessonProgress) error
}

// ProgressService is the use-case boundary for a student's lesson progress.
type ProgressService interface {
	// Summary covers the student's grade when gradeID is set, else every published lesson.
	Summary(ctx context.Context, userID int64, gradeID *int64) (ProgressSummary, error)
	// CompleteLesson marks a published lesson done; repeating it keeps the first completion time.
	CompleteLesson(ctx context.Context, userID, lessonID int64) (*LessonProgress, error)
	// OpenLesson records that the student is reading a published lesson.
	OpenLesson(ctx context.Context, userID, lessonID int64) error
}

// NewProgressService wires the progress service.
func NewProgressService(repo ProgressRepository, clk clock.Clock, log *slog.Logger) ProgressService {
	if log == nil {
		log = slog.Default()
	}
	return &progressService{repo: repo, clock: clk, log: log}
}

type progressService struct {
	repo  ProgressRepository
	clock clock.Clock
	log   *slog.Logger
}

func (s *progressService) Summary(ctx context.Context, userID int64, gradeID *int64) (ProgressSummary, error) {
	scopes, err := s.repo.PublishedLessonScopes(ctx, gradeID)
	if err != nil {
		return ProgressSummary{}, fmt.Errorf("progress: list lessons: %w", err)
	}
	rows, err := s.repo.ListProgress(ctx, userID)
	if err != nil {
		return ProgressSummary{}, fmt.Errorf("progress: list progress: %w", err)
	}
	subjects, err := s.repo.ListSubjects(ctx)
	if err != nil {
		return ProgressSummary{}, fmt.Errorf("progress: list subjects: %w", err)
	}

	byLesson := make(map[int64]*LessonProgress, len(rows))
	for i := range rows {
		byLesson[rows[i].LessonID] = &rows[i]
	}
	totals := map[int64]int{}
	completed := map[int64]int{}
	summary := ProgressSummary{Subjects: []SubjectProgress{}, CompletedLessonIDs: []int64{}}
	for _, scope := range scopes {
		totals[scope.SubjectID]++
		summary.Total++
		row := byLesson[scope.LessonID]
		if row == nil {
			continue
		}
		if row.IsCompleted() {
			completed[scope.SubjectID]++
			summary.Completed++
			summary.CompletedLessonIDs = append(summary.CompletedLessonIDs, scope.LessonID)
		} else if summary.Continue == nil || row.LastOpenedAt.After(summary.Continue.OpenedAt) {
			summary.Continue = &ContinueLesson{LessonScope: scope, OpenedAt: row.LastOpenedAt}
		}
	}
	for i := range subjects {
		total := totals[subjects[i].ID]
		if total == 0 {
			continue
		}
		summary.Subjects = append(summary.Subjects, SubjectProgress{
			Subject:   subjects[i],
			Completed: completed[subjects[i].ID],
			Total:     total,
			Percent:   percent(completed[subjects[i].ID], total),
		})
	}
	summary.Percent = percent(summary.Completed, summary.Total)
	return summary, nil
}

// percent rounds half up; an empty scope is 0%.
func percent(done, total int) int {
	if total == 0 {
		return 0
	}
	return (done*100 + total/2) / total
}

func (s *progressService) CompleteLesson(ctx context.Context, userID, lessonID int64) (*LessonProgress, error) {
	if err := s.requirePublished(ctx, lessonID); err != nil {
		return nil, err
	}
	row, err := s.repo.FindProgress(ctx, userID, lessonID)
	if err != nil {
		return nil, fmt.Errorf("progress: find: %w", err)
	}
	now := s.clock.Now()
	if row == nil {
		row = &LessonProgress{UserID: userID, LessonID: lessonID, LastOpenedAt: now}
	}
	if row.IsCompleted() {
		return row, nil
	}
	row.CompletedAt = &now
	if err := s.repo.SaveProgress(ctx, row); err != nil {
		return nil, fmt.Errorf("progress: save: %w", err)
	}
	return row, nil
}

// requirePublished hides drafts the same way a missing lesson is hidden.
func (s *progressService) requirePublished(ctx context.Context, lessonID int64) error {
	lesson, err := s.repo.FindLesson(ctx, lessonID)
	if err != nil {
		if apperrors.Is(err, apperrors.CodeNotFound) {
			return apperrors.NotFound("lesson not found")
		}
		return fmt.Errorf("progress: find lesson: %w", err)
	}
	if !lesson.IsPublished() {
		return apperrors.NotFound("lesson not found")
	}
	return nil
}

func (s *progressService) OpenLesson(ctx context.Context, userID, lessonID int64) error {
	if err := s.requirePublished(ctx, lessonID); err != nil {
		return err
	}
	row, err := s.repo.FindProgress(ctx, userID, lessonID)
	if err != nil {
		return fmt.Errorf("progress: find: %w", err)
	}
	if row == nil {
		row = &LessonProgress{UserID: userID, LessonID: lessonID}
	}
	row.LastOpenedAt = s.clock.Now()
	if err := s.repo.SaveProgress(ctx, row); err != nil {
		return fmt.Errorf("progress: save: %w", err)
	}
	return nil
}
