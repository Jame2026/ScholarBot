package controllers

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
)

// CatalogController serves the Khmer lesson hierarchy. Lesson content is
// cacheable and public; draft lessons are visible only to staff.
type CatalogController struct {
	Base
}

// NewCatalogController builds the catalog controller.
func NewCatalogController(base Base) *CatalogController { return &CatalogController{Base: base} }

// Grades lists every grade.
func (h *CatalogController) Grades(c *gin.Context) {
	grades, err := h.deps.Catalog.ListGrades(c.Request.Context())
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	// Reference data changes rarely: cache it at the edge for a short window.
	c.Header("Cache-Control", "public, max-age=300, stale-while-revalidate=86400")
	resources.OK(c, resources.ToGradeResources(grades))
}

// Subjects lists every subject.
func (h *CatalogController) Subjects(c *gin.Context) {
	subjects, err := h.deps.Catalog.ListSubjects(c.Request.Context())
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "public, max-age=300, stale-while-revalidate=86400")
	resources.OK(c, resources.ToSubjectResources(subjects))
}

// Chapters lists the chapters of a grade+subject curriculum.
func (h *CatalogController) Chapters(c *gin.Context) {
	gradeID, err := queryID(c, "grade_id")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	subjectID, err := queryID(c, "subject_id")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}

	chapters, err := h.deps.Catalog.ListChapters(c.Request.Context(), gradeID, subjectID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "public, max-age=300")
	resources.OK(c, resources.ToChapterResources(chapters))
}

// Lessons lists lessons, optionally filtered by grade, subject or chapter.
func (h *CatalogController) Lessons(c *gin.Context) {
	params := resources.Pagination(c)
	filter := catalog.LessonFilter{
		Status:  catalog.StatusPublished,
		Public:  true,
		Page:    params.Page,
		PerPage: params.PerPage,
	}
	if chapterID, err := optionalQueryID(c, "chapter_id"); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	} else if chapterID != nil {
		filter.ChapterID = chapterID
	}
	if gradeID, err := optionalQueryID(c, "grade_id"); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	} else if gradeID != nil {
		filter.GradeID = gradeID
	}
	if subjectID, err := optionalQueryID(c, "subject_id"); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	} else if subjectID != nil {
		filter.SubjectID = subjectID
	}
	filter.Search = c.Query("q")

	lessons, total, err := h.deps.Catalog.ListLessons(c.Request.Context(), filter)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "public, max-age=120")
	resources.OKMeta(c, resources.ToLessonResources(lessons), params.BuildMeta(total))
}

// Lesson returns one lesson with its ordered sections.
func (h *CatalogController) Lesson(c *gin.Context) {
	lessonID, err := pathID(c, "lessonId")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	lesson, sections, err := h.deps.Catalog.GetLesson(c.Request.Context(), lessonID, false)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "public, max-age=600")
	resources.OK(c, resources.ToLessonDetailResource(*lesson, sections))
}

// queryID reads a required positive integer query parameter.
func queryID(c *gin.Context, name string) (int64, error) {
	value, err := strconv.ParseInt(c.Query(name), 10, 64)
	if err != nil || value <= 0 {
		return 0, apperrors.Validation("%s must be a positive integer", name).WithDetail(name, "invalid")
	}
	return value, nil
}

// optionalQueryID reads an optional positive integer query parameter.
func optionalQueryID(c *gin.Context, name string) (*int64, error) {
	raw := c.Query(name)
	if raw == "" {
		return nil, nil
	}
	value, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || value <= 0 {
		return nil, apperrors.Validation("%s must be a positive integer", name).WithDetail(name, "invalid")
	}
	return &value, nil
}

// pathID reads a required positive integer path parameter.
func pathID(c *gin.Context, name string) (int64, error) {
	value, err := strconv.ParseInt(c.Param(name), 10, 64)
	if err != nil || value <= 0 {
		return 0, apperrors.Validation("%s must be a positive integer", name).WithDetail(name, "invalid")
	}
	return value, nil
}
