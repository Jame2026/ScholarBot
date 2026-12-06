package catalog

import (
	"context"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/platform/clock"
	"github.com/Jame2026/ScholarBot/internal/platform/logger"
)

var progressNow = time.Date(2026, 3, 1, 9, 0, 0, 0, time.UTC)

const (
	student      int64 = 7
	otherStudent int64 = 8
	grade10      int64 = 10
	grade11      int64 = 11
	algebra      int64 = 1
	biology      int64 = 2
)

func newProgressService(t *testing.T) (ProgressService, *fakeProgressRepo) {
	t.Helper()
	repo := newFakeProgressRepo()
	repo.addSubject(algebra, "ពិជគណិត")
	repo.addSubject(biology, "ជីវវិទ្យា")
	return NewProgressService(repo, clock.NewFake(progressNow), logger.Discard()), repo
}

func TestSummary_CountsCompletedPerSubjectAndRoundsPercent(t *testing.T) {
	t.Parallel()

	svc, repo := newProgressService(t)
	for id := int64(1); id <= 12; id++ {
		repo.addLesson(id, algebra, grade10, StatusPublished)
	}
	for id := int64(21); id <= 23; id++ {
		repo.addLesson(id, biology, grade10, StatusPublished)
	}
	for id := int64(1); id <= 11; id++ {
		repo.complete(student, id, progressNow.Add(-time.Hour))
	}
	repo.complete(otherStudent, 21, progressNow)

	summary, err := svc.Summary(context.Background(), student, nil)
	if err != nil {
		t.Fatalf("Summary() error = %v", err)
	}

	// 11 of 15 published lessons → 73%; algebra 11/12 → 92%; biology 0/3.
	if summary.Completed != 11 || summary.Total != 15 || summary.Percent != 73 {
		t.Fatalf("overall = %d/%d %d%%, want 11/15 73%%", summary.Completed, summary.Total, summary.Percent)
	}
	if len(summary.Subjects) != 2 {
		t.Fatalf("subjects = %d, want 2", len(summary.Subjects))
	}
	got := summary.Subjects[0]
	if got.Subject.ID != algebra || got.Completed != 11 || got.Total != 12 || got.Percent != 92 {
		t.Fatalf("algebra = %+v, want 11/12 92%%", got)
	}
	got = summary.Subjects[1]
	if got.Subject.ID != biology || got.Completed != 0 || got.Total != 3 || got.Percent != 0 {
		t.Fatalf("biology = %+v, want 0/3 0%%", got)
	}
}

func TestSummary_ScopesToGradeAndSkipsDrafts(t *testing.T) {
	t.Parallel()

	svc, repo := newProgressService(t)
	repo.addLesson(1, algebra, grade10, StatusPublished)
	repo.addLesson(2, algebra, grade10, StatusDraft)
	repo.addLesson(3, algebra, grade11, StatusPublished)
	repo.addLesson(4, biology, grade11, StatusPublished)
	repo.complete(student, 1, progressNow)
	repo.complete(student, 3, progressNow)

	grade := grade10
	summary, err := svc.Summary(context.Background(), student, &grade)
	if err != nil {
		t.Fatalf("Summary() error = %v", err)
	}
	if summary.Completed != 1 || summary.Total != 1 || summary.Percent != 100 {
		t.Fatalf("overall = %d/%d %d%%, want 1/1 100%%", summary.Completed, summary.Total, summary.Percent)
	}
	if len(summary.Subjects) != 1 || summary.Subjects[0].Subject.ID != algebra {
		t.Fatalf("subjects = %+v, want only algebra (biology has no grade-10 lessons)", summary.Subjects)
	}
	// Lesson 3 is done too, but it is grade 11, so only lesson 1 is listed.
	if len(summary.CompletedLessonIDs) != 1 || summary.CompletedLessonIDs[0] != 1 {
		t.Fatalf("completed lesson ids = %v, want [1]", summary.CompletedLessonIDs)
	}
}

func TestSummary_EmptyCatalogIsZeroPercent(t *testing.T) {
	t.Parallel()

	svc, _ := newProgressService(t)
	summary, err := svc.Summary(context.Background(), student, nil)
	if err != nil {
		t.Fatalf("Summary() error = %v", err)
	}
	if summary.Total != 0 || summary.Percent != 0 || len(summary.Subjects) != 0 {
		t.Fatalf("summary = %+v, want empty", summary)
	}
}

func TestCompleteLesson_IsIdempotentAndKeepsFirstCompletion(t *testing.T) {
	t.Parallel()

	svc, repo := newProgressService(t)
	repo.addLesson(1, algebra, grade10, StatusPublished)
	earlier := progressNow.Add(-48 * time.Hour)
	repo.open(student, 1, earlier)
	ctx := context.Background()

	first, err := svc.CompleteLesson(ctx, student, 1)
	if err != nil {
		t.Fatalf("CompleteLesson() error = %v", err)
	}
	if first.CompletedAt == nil || !first.CompletedAt.Equal(progressNow) {
		t.Fatalf("completed_at = %v, want %v", first.CompletedAt, progressNow)
	}

	repo.complete(student, 1, earlier)
	again, err := svc.CompleteLesson(ctx, student, 1)
	if err != nil {
		t.Fatalf("second CompleteLesson() error = %v", err)
	}
	if !again.CompletedAt.Equal(earlier) {
		t.Fatalf("completed_at moved to %v, want the first completion %v", again.CompletedAt, earlier)
	}
}

func TestCompleteLesson_RejectsDraftAndMissingLessons(t *testing.T) {
	t.Parallel()

	svc, repo := newProgressService(t)
	repo.addLesson(2, algebra, grade10, StatusDraft)
	ctx := context.Background()

	for _, lessonID := range []int64{2, 99} {
		if _, err := svc.CompleteLesson(ctx, student, lessonID); !apperrors.Is(err, apperrors.CodeNotFound) {
			t.Fatalf("CompleteLesson(%d) error = %v, want not found", lessonID, err)
		}
	}
	if rows, _ := repo.ListProgress(ctx, student); len(rows) != 0 {
		t.Fatalf("progress rows = %d, want none written", len(rows))
	}
}

func TestSummary_ContinueIsLatestOpenedUnfinishedLesson(t *testing.T) {
	t.Parallel()

	svc, repo := newProgressService(t)
	for id := int64(1); id <= 4; id++ {
		repo.addLesson(id, algebra, grade10, StatusPublished)
	}
	repo.addLesson(5, algebra, grade10, StatusDraft)
	ctx := context.Background()

	repo.open(student, 1, progressNow.Add(-3*time.Hour))
	repo.open(student, 2, progressNow.Add(-2*time.Hour))
	repo.complete(student, 3, progressNow.Add(-time.Minute))
	repo.open(student, 5, progressNow)

	summary, err := svc.Summary(ctx, student, nil)
	if err != nil {
		t.Fatalf("Summary() error = %v", err)
	}
	if summary.Continue == nil || summary.Continue.LessonID != 2 {
		t.Fatalf("continue = %+v, want lesson 2 (newest unfinished published)", summary.Continue)
	}
	if summary.Continue.SubjectID != algebra || summary.Continue.ChapterID != algebra*10 {
		t.Fatalf("continue scope = %+v, want algebra chapter", summary.Continue)
	}

	if err := svc.OpenLesson(ctx, student, 1); err != nil {
		t.Fatalf("OpenLesson() error = %v", err)
	}
	summary, _ = svc.Summary(ctx, student, nil)
	if summary.Continue == nil || summary.Continue.LessonID != 1 {
		t.Fatalf("after reopening, continue = %+v, want lesson 1", summary.Continue)
	}
}

func TestOpenLesson_KeepsCompletionAndRejectsDrafts(t *testing.T) {
	t.Parallel()

	svc, repo := newProgressService(t)
	repo.addLesson(1, algebra, grade10, StatusPublished)
	repo.addLesson(2, algebra, grade10, StatusDraft)
	done := progressNow.Add(-time.Hour)
	repo.complete(student, 1, done)
	ctx := context.Background()

	if err := svc.OpenLesson(ctx, student, 1); err != nil {
		t.Fatalf("OpenLesson() error = %v", err)
	}
	row, _ := repo.FindProgress(ctx, student, 1)
	if row.CompletedAt == nil || !row.CompletedAt.Equal(done) || !row.LastOpenedAt.Equal(progressNow) {
		t.Fatalf("row = %+v, want completion kept and last_opened_at = now", row)
	}
	if err := svc.OpenLesson(ctx, student, 2); !apperrors.Is(err, apperrors.CodeNotFound) {
		t.Fatalf("OpenLesson(draft) error = %v, want not found", err)
	}
}

func TestSummary_NoContinueWhenEverythingOpenedIsDone(t *testing.T) {
	t.Parallel()

	svc, repo := newProgressService(t)
	repo.addLesson(1, algebra, grade10, StatusPublished)
	repo.complete(student, 1, progressNow)

	summary, err := svc.Summary(context.Background(), student, nil)
	if err != nil {
		t.Fatalf("Summary() error = %v", err)
	}
	if summary.Continue != nil {
		t.Fatalf("continue = %+v, want none", summary.Continue)
	}
}

var _ ProgressRepository = (*repository)(nil)
