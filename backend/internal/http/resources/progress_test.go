package resources

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
)

func TestProgressSummaryResourceShape(t *testing.T) {
	opened := time.Date(2026, 12, 6, 8, 0, 0, 0, time.UTC)
	summary := catalog.ProgressSummary{
		Completed: 11, Total: 15, Percent: 73,
		Subjects: []catalog.SubjectProgress{{
			Subject:   catalog.Subject{ID: 3, Code: "math", NameKm: "គណិតវិទ្យា", NameEn: "Math"},
			Completed: 11, Total: 12, Percent: 92,
		}},
		Continue: &catalog.ContinueLesson{
			LessonScope: catalog.LessonScope{LessonID: 42, ChapterID: 5, SubjectID: 3, GradeID: 10, TitleKm: "សមីការ", Number: 2, Published: true},
			OpenedAt:    opened,
		},
		CompletedLessonIDs: []int64{7, 9},
	}

	raw, err := json.Marshal(ToProgressSummaryResource(summary))
	if err != nil {
		t.Fatal(err)
	}
	got := string(raw)
	for _, want := range []string{
		`"completed":11`, `"total":15`, `"percent":73`,
		`"subjects":[{"subject":{"id":"3","code":"math","name_km":"គណិតវិទ្យា","name_en":"Math"},"completed":11,"total":12,"percent":92}]`,
		`"continue":{"lesson_id":"42","chapter_id":"5","subject_id":"3","title_km":"សមីការ","number":2,"opened_at":"2026-12-06T08:00:00Z"}`,
		`"completed_lesson_ids":["7","9"]`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %s in %s", want, got)
		}
	}
	for _, leak := range []string{"user_id", "UserID", "GradeID", "grade_id", "Published"} {
		if strings.Contains(got, leak) {
			t.Errorf("leaked %s in %s", leak, got)
		}
	}
}

func TestProgressSummaryResourceEmpty(t *testing.T) {
	raw, err := json.Marshal(ToProgressSummaryResource(catalog.ProgressSummary{}))
	if err != nil {
		t.Fatal(err)
	}
	if got := string(raw); !strings.Contains(got, `"subjects":[]`) || !strings.Contains(got, `"continue":null`) || !strings.Contains(got, `"completed_lesson_ids":[]`) {
		t.Errorf("empty summary = %s, want subjects [], continue null and no completed ids", got)
	}
}

func TestLessonProgressResourceShape(t *testing.T) {
	opened := time.Date(2026, 12, 6, 8, 0, 0, 0, time.UTC)
	done := opened.Add(5 * time.Minute)
	raw, err := json.Marshal(ToLessonProgressResource(catalog.LessonProgress{ID: 9, UserID: 7, LessonID: 42, LastOpenedAt: opened, CompletedAt: &done}))
	if err != nil {
		t.Fatal(err)
	}
	want := `{"lesson_id":"42","last_opened_at":"2026-12-06T08:00:00Z","completed_at":"2026-12-06T08:05:00Z"}`
	if got := string(raw); got != want {
		t.Errorf("got %s, want %s", got, want)
	}
}
