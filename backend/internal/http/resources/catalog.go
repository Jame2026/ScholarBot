package resources

import (
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
)

// GradeResource is the API shape of a grade.
type GradeResource struct {
	ID     string `json:"id"`
	Code   string `json:"code"`
	NameKm string `json:"name_km"`
	NameEn string `json:"name_en"`
}

// SubjectResource is the API shape of a subject.
type SubjectResource struct {
	ID     string `json:"id"`
	Code   string `json:"code"`
	NameKm string `json:"name_km"`
	NameEn string `json:"name_en"`
}

// ChapterResource is the API shape of a chapter.
type ChapterResource struct {
	ID      string  `json:"id"`
	Number  int     `json:"number"`
	TitleKm string  `json:"title_km"`
	TitleEn *string `json:"title_en"`
}

// LessonResource is the summary shape used in lists.
type LessonResource struct {
	ID        string  `json:"id"`
	ChapterID string  `json:"chapter_id"`
	Number    int     `json:"number"`
	TitleKm   string  `json:"title_km"`
	SummaryKm *string `json:"summary_km"`
	Status    string  `json:"status"`
}

// SectionResource is one structured content block.
type SectionResource struct {
	ID        string  `json:"id"`
	Type      string  `json:"type"`
	HeadingKm *string `json:"heading_km"`
	BodyKm    string  `json:"body_km"`
	SortOrder int     `json:"sort_order"`
}

// LessonDetailResource is the reader payload: lesson plus ordered sections.
type LessonDetailResource struct {
	LessonResource
	Sections []SectionResource `json:"sections"`
}

// LessonsResource wraps a page of lessons.
type LessonsResource struct {
	Lessons []LessonResource `json:"lessons"`
}

// ToGradeResources shapes every grade.
func ToGradeResources(grades []catalog.Grade) []GradeResource {
	out := make([]GradeResource, 0, len(grades))
	for _, grade := range grades {
		out = append(out, GradeResource{
			ID:     itoa(grade.ID),
			Code:   grade.Code,
			NameKm: grade.NameKm,
			NameEn: grade.NameEn,
		})
	}
	return out
}

// ToSubjectResources shapes every subject.
func ToSubjectResources(subjects []catalog.Subject) []SubjectResource {
	out := make([]SubjectResource, 0, len(subjects))
	for _, subject := range subjects {
		out = append(out, ToSubjectResource(subject))
	}
	return out
}

// ToSubjectResource shapes one subject.
func ToSubjectResource(subject catalog.Subject) SubjectResource {
	return SubjectResource{
		ID:     itoa(subject.ID),
		Code:   subject.Code,
		NameKm: subject.NameKm,
		NameEn: subject.NameEn,
	}
}

// ToChapterResources shapes every chapter.
func ToChapterResources(chapters []catalog.Chapter) []ChapterResource {
	out := make([]ChapterResource, 0, len(chapters))
	for _, chapter := range chapters {
		out = append(out, ChapterResource{
			ID:      itoa(chapter.ID),
			Number:  chapter.Number,
			TitleKm: chapter.TitleKm,
			TitleEn: chapter.TitleEn,
		})
	}
	return out
}

// ToLessonResource shapes a lesson summary.
func ToLessonResource(lesson catalog.Lesson) LessonResource {
	return LessonResource{
		ID:        itoa(lesson.ID),
		ChapterID: itoa(lesson.ChapterID),
		Number:    lesson.Number,
		TitleKm:   lesson.TitleKm,
		SummaryKm: lesson.SummaryKm,
		Status:    lesson.Status,
	}
}

// ToLessonResources shapes a page of lesson summaries.
func ToLessonResources(lessons []catalog.Lesson) []LessonResource {
	out := make([]LessonResource, 0, len(lessons))
	for _, lesson := range lessons {
		out = append(out, ToLessonResource(lesson))
	}
	return out
}

// ToLessonDetailResource shapes a lesson with its sections, ordered by the service.
func ToLessonDetailResource(lesson catalog.Lesson, sections []catalog.LessonSection) LessonDetailResource {
	out := LessonDetailResource{
		LessonResource: ToLessonResource(lesson),
		Sections:       make([]SectionResource, 0, len(sections)),
	}
	for _, section := range sections {
		out.Sections = append(out.Sections, SectionResource{
			ID:        itoa(section.ID),
			Type:      section.Type,
			HeadingKm: section.HeadingKm,
			BodyKm:    section.BodyKm,
			SortOrder: section.SortOrder,
		})
	}
	return out
}
