package catalog

import (
	"context"
	"log/slog"
	"strings"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
)

// PublishInput is the staff decision to publish a lesson.
type PublishInput struct {
	LessonID int64
	Publish  bool
	Reason   string
}

// Service is the catalog use-case boundary.
type Service interface {
	ListGrades(ctx context.Context) ([]Grade, error)
	ListSubjects(ctx context.Context) ([]Subject, error)
	ListChapters(ctx context.Context, gradeID, subjectID int64) ([]Chapter, error)
	ListLessons(ctx context.Context, filter LessonFilter) ([]Lesson, int64, error)
	GetLesson(ctx context.Context, lessonID int64, includeUnpublished bool) (*Lesson, []LessonSection, error)
	PublishLesson(ctx context.Context, in PublishInput) (*Lesson, error)
	// SetPublished is the staff-facing publish toggle used by the admin module.
	SetPublished(ctx context.Context, lessonID int64, publish bool, reason string) error
	Stats(ctx context.Context) (CatalogStats, error)
	// ScopeForChapter resolves the grade and subject of a chapter, used by the
	// embedding pipeline to scope retrieval.
	ScopeForChapter(ctx context.Context, chapterID int64) (ScopeRef, error)
}

// CatalogStats feeds the admin overview.
type CatalogStats struct {
	PublishedLessons int64 `json:"published_lessons"`
	DraftLessons     int64 `json:"draft_lessons"`
}

// NewService wires the catalog service.
func NewService(repo Repository, clk clock.Clock, log *slog.Logger) Service {
	if log == nil {
		log = slog.Default()
	}
	return &service{repo: repo, clock: clk, log: log}
}

type service struct {
	repo  Repository
	clock clock.Clock
	log   *slog.Logger
}

func (s *service) ListGrades(ctx context.Context) ([]Grade, error) {
	return s.repo.ListGrades(ctx)
}

func (s *service) ListSubjects(ctx context.Context) ([]Subject, error) {
	return s.repo.ListSubjects(ctx)
}

// ListChapters resolves the current curriculum for a grade+subject pair and
// returns its chapters. It returns an empty list, not an error, when a grade has
// no curriculum yet so screens can show a proper empty state.
func (s *service) ListChapters(ctx context.Context, gradeID, subjectID int64) ([]Chapter, error) {
	if gradeID <= 0 || subjectID <= 0 {
		return nil, apperrors.Validation("grade_id and subject_id are required")
	}
	curriculum, err := s.repo.FindCurriculum(ctx, gradeID, subjectID)
	if err != nil {
		if apperrors.Is(err, apperrors.CodeNotFound) {
			return []Chapter{}, nil
		}
		return nil, err
	}
	return s.repo.ListChapters(ctx, curriculum.ID)
}

func (s *service) ListLessons(ctx context.Context, filter LessonFilter) ([]Lesson, int64, error) {
	return s.repo.ListLessons(ctx, filter)
}

// GetLesson loads a lesson and its ordered sections. Draft lessons are visible
// only to staff: passing includeUnpublished hides them from students.
func (s *service) GetLesson(ctx context.Context, lessonID int64, includeUnpublished bool) (*Lesson, []LessonSection, error) {
	if lessonID <= 0 {
		return nil, nil, apperrors.Validation("lesson id is required")
	}
	lesson, err := s.repo.FindLesson(ctx, lessonID)
	if err != nil {
		return nil, nil, err
	}
	if !includeUnpublished && !lesson.IsPublished() {
		return nil, nil, apperrors.NotFound("lesson not found")
	}
	sections, err := s.repo.ListSections(ctx, lesson.ID)
	if err != nil {
		return nil, nil, err
	}
	return lesson, sections, nil
}

// PublishLesson flips a lesson between draft and published. Publishing requires
// at least one section: an empty lesson must never reach students.
func (s *service) PublishLesson(ctx context.Context, in PublishInput) (*Lesson, error) {
	if strings.TrimSpace(in.Reason) == "" {
		return nil, apperrors.Validation("a reason is required for content review").WithDetail("reason", "required")
	}
	lesson, err := s.repo.FindLesson(ctx, in.LessonID)
	if err != nil {
		return nil, err
	}

	target := StatusDraft
	if in.Publish {
		target = StatusPublished
		sections, secErr := s.repo.ListSections(ctx, lesson.ID)
		if secErr != nil {
			return nil, secErr
		}
		if len(sections) == 0 {
			return nil, apperrors.Conflict("cannot publish a lesson without sections")
		}
	}

	if lesson.Status == target {
		return lesson, nil
	}
	if err := s.repo.UpdateLessonStatus(ctx, lesson.ID, target); err != nil {
		return nil, err
	}
	lesson.Status = target
	lesson.UpdatedAt = s.clock.Now()

	s.log.InfoContext(ctx, "catalog: lesson status changed",
		slog.Int64("lesson_id", lesson.ID),
		slog.String("status", target),
		slog.String("reason", in.Reason),
	)
	return lesson, nil
}

// Stats returns catalog counters for the admin overview.
func (s *service) Stats(ctx context.Context) (CatalogStats, error) {
	published, err := s.repo.CountPublishedLessons(ctx)
	if err != nil {
		return CatalogStats{}, err
	}
	drafts, err := s.repo.CountDraftLessons(ctx)
	if err != nil {
		return CatalogStats{}, err
	}
	return CatalogStats{PublishedLessons: published, DraftLessons: drafts}, nil
}

// SetPublished publishes or unpublishes a lesson. The admin module validates the
// reason and writes the audit row around this call.
func (s *service) SetPublished(ctx context.Context, lessonID int64, publish bool, reason string) error {
	_, err := s.PublishLesson(ctx, PublishInput{LessonID: lessonID, Publish: publish, Reason: reason})
	return err
}
// ScopeRef is the resolved grade/subject scope of a chapter.
type ScopeRef struct {
	GradeID   int64
	SubjectID int64
}

// ScopeForChapter resolves a chapter's curriculum scope.
func (s *service) ScopeForChapter(ctx context.Context, chapterID int64) (ScopeRef, error) {
	scope, err := s.repo.ScopeForChapter(ctx, chapterID)
	if err != nil {
		return ScopeRef{}, err
	}
	return ScopeRef{GradeID: scope.GradeID, SubjectID: scope.SubjectID}, nil
}
