package resources

import "github.com/Jame2026/ScholarBot/internal/modules/catalog"

// SubjectProgressResource is x of y published lessons done in one subject.
type SubjectProgressResource struct {
	Subject   SubjectResource `json:"subject"`
	Completed int             `json:"completed"`
	Total     int             `json:"total"`
	Percent   int             `json:"percent"`
}

// ContinueLessonResource carries the ids the student reader route needs.
type ContinueLessonResource struct {
	LessonID  string `json:"lesson_id"`
	ChapterID string `json:"chapter_id"`
	SubjectID string `json:"subject_id"`
	TitleKm   string `json:"title_km"`
	Number    int    `json:"number"`
	OpenedAt  string `json:"opened_at"`
}

// ProgressSummaryResource is the student's own progress overview.
type ProgressSummaryResource struct {
	Completed          int                       `json:"completed"`
	Total              int                       `json:"total"`
	Percent            int                       `json:"percent"`
	Subjects           []SubjectProgressResource `json:"subjects"`
	Continue           *ContinueLessonResource   `json:"continue"`
	CompletedLessonIDs []string                  `json:"completed_lesson_ids"`
}

// LessonProgressResource is one lesson's progress for the calling student.
type LessonProgressResource struct {
	LessonID     string  `json:"lesson_id"`
	LastOpenedAt string  `json:"last_opened_at"`
	CompletedAt  *string `json:"completed_at"`
}

// ToProgressSummaryResource shapes a progress summary for the API.
func ToProgressSummaryResource(summary catalog.ProgressSummary) ProgressSummaryResource {
	out := ProgressSummaryResource{
		Completed:          summary.Completed,
		Total:              summary.Total,
		Percent:            summary.Percent,
		Subjects:           make([]SubjectProgressResource, 0, len(summary.Subjects)),
		CompletedLessonIDs: make([]string, 0, len(summary.CompletedLessonIDs)),
	}
	for i := range summary.Subjects {
		row := summary.Subjects[i]
		out.Subjects = append(out.Subjects, SubjectProgressResource{
			Subject:   ToSubjectResource(row.Subject),
			Completed: row.Completed,
			Total:     row.Total,
			Percent:   row.Percent,
		})
	}
	for _, id := range summary.CompletedLessonIDs {
		out.CompletedLessonIDs = append(out.CompletedLessonIDs, itoa(id))
	}
	if next := summary.Continue; next != nil {
		out.Continue = &ContinueLessonResource{
			LessonID:  itoa(next.LessonID),
			ChapterID: itoa(next.ChapterID),
			SubjectID: itoa(next.SubjectID),
			TitleKm:   next.TitleKm,
			Number:    next.Number,
			OpenedAt:  formatTime(next.OpenedAt),
		}
	}
	return out
}

// ToLessonProgressResource shapes one progress row without the owner's id.
func ToLessonProgressResource(row catalog.LessonProgress) LessonProgressResource {
	return LessonProgressResource{
		LessonID:     itoa(row.LessonID),
		LastOpenedAt: formatTime(row.LastOpenedAt),
		CompletedAt:  formatTimePtr(row.CompletedAt),
	}
}
