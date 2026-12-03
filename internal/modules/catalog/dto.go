package catalog

import "strconv"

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

// ToGradeResource shapes a grade.
func ToGradeResource(grade Grade) GradeResource {
	return GradeResource{
		ID:     formatID(grade.ID),
		Code:   grade.Code,
		NameKm: grade.NameKm,
		NameEn: grade.NameEn,
	}
}

// ToSubjectResource shapes a subject.
func ToSubjectResource(subject Subject) SubjectResource {
	return SubjectResource{
		ID:     formatID(subject.ID),
		Code:   subject.Code,
		NameKm: subject.NameKm,
		NameEn: subject.NameEn,
	}
}

// ToChapterResource shapes a chapter.
func ToChapterResource(chapter Chapter) ChapterResource {
	return ChapterResource{
		ID:      formatID(chapter.ID),
		Number:  chapter.Number,
		TitleKm: chapter.TitleKm,
		TitleEn: chapter.TitleEn,
	}
}

// ToLessonResource shapes a lesson summary.
func ToLessonResource(lesson Lesson) LessonResource {
	return LessonResource{
		ID:        formatID(lesson.ID),
		ChapterID: formatID(lesson.ChapterID),
		Number:    lesson.Number,
		TitleKm:   lesson.TitleKm,
		SummaryKm: lesson.SummaryKm,
		Status:    lesson.Status,
	}
}

// ToSectionResource shapes a section.
func ToSectionResource(section LessonSection) SectionResource {
	return SectionResource{
		ID:        formatID(section.ID),
		Type:      section.Type,
		HeadingKm: section.HeadingKm,
		BodyKm:    section.BodyKm,
		SortOrder: section.SortOrder,
	}
}

// ToLessonDetailResource shapes a lesson with its sections.
func ToLessonDetailResource(lesson Lesson, sections []LessonSection) LessonDetailResource {
	out := LessonDetailResource{
		LessonResource: ToLessonResource(lesson),
		Sections:       make([]SectionResource, 0, len(sections)),
	}
	for _, section := range sections {
		out.Sections = append(out.Sections, ToSectionResource(section))
	}
	return out
}

// LessonsResource wraps a page of lessons.
type LessonsResource struct {
	Lessons []LessonResource `json:"lessons"`
}

// formatID renders an internal identifier for API output. The catalog is
// public reference data, so stable integer ids are acceptable here; user
// resources use public_id instead.
func formatID(id int64) string { return strconv.FormatInt(id, 10) }
