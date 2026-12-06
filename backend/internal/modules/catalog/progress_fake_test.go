package catalog

import (
	"context"
	"sort"
	"time"

	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
)

type progressKey struct{ userID, lessonID int64 }

type fakeProgressRepo struct {
	subjects []Subject
	lessons  map[int64]Lesson
	scopes   []LessonScope
	progress map[progressKey]LessonProgress
}

func newFakeProgressRepo() *fakeProgressRepo {
	return &fakeProgressRepo{lessons: map[int64]Lesson{}, progress: map[progressKey]LessonProgress{}}
}

func (f *fakeProgressRepo) addSubject(id int64, nameKm string) {
	f.subjects = append(f.subjects, Subject{ID: id, Code: nameKm, NameKm: nameKm, SortOrder: int(id)})
}

// addLesson adds a lesson in a subject; gradeID scopes it for grade filtering.
func (f *fakeProgressRepo) addLesson(id, subjectID, gradeID int64, status string) {
	f.lessons[id] = Lesson{ID: id, ChapterID: subjectID * 10, Number: int(id), TitleKm: "lesson", Status: status}
	f.scopes = append(f.scopes, LessonScope{LessonID: id, ChapterID: subjectID * 10, SubjectID: subjectID, GradeID: gradeID, TitleKm: "lesson", Number: int(id), Published: status == StatusPublished})
}

func (f *fakeProgressRepo) FindLesson(_ context.Context, id int64) (*Lesson, error) {
	lesson, ok := f.lessons[id]
	if !ok {
		return nil, apperrors.NotFound("lesson")
	}
	return &lesson, nil
}

func (f *fakeProgressRepo) ListSubjects(context.Context) ([]Subject, error) {
	return f.subjects, nil
}

func (f *fakeProgressRepo) PublishedLessonScopes(_ context.Context, gradeID *int64) ([]LessonScope, error) {
	out := []LessonScope{}
	for _, scope := range f.scopes {
		if !scope.Published || (gradeID != nil && scope.GradeID != *gradeID) {
			continue
		}
		out = append(out, scope)
	}
	return out, nil
}

func (f *fakeProgressRepo) ListProgress(_ context.Context, userID int64) ([]LessonProgress, error) {
	out := []LessonProgress{}
	for key, row := range f.progress {
		if key.userID == userID {
			out = append(out, row)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].LessonID < out[j].LessonID })
	return out, nil
}

func (f *fakeProgressRepo) FindProgress(_ context.Context, userID, lessonID int64) (*LessonProgress, error) {
	row, ok := f.progress[progressKey{userID, lessonID}]
	if !ok {
		return nil, nil
	}
	return &row, nil
}

func (f *fakeProgressRepo) SaveProgress(_ context.Context, row *LessonProgress) error {
	f.progress[progressKey{row.UserID, row.LessonID}] = *row
	return nil
}

func (f *fakeProgressRepo) open(userID, lessonID int64, at time.Time) {
	f.progress[progressKey{userID, lessonID}] = LessonProgress{UserID: userID, LessonID: lessonID, LastOpenedAt: at}
}

func (f *fakeProgressRepo) complete(userID, lessonID int64, at time.Time) {
	f.progress[progressKey{userID, lessonID}] = LessonProgress{UserID: userID, LessonID: lessonID, LastOpenedAt: at, CompletedAt: &at}
}
