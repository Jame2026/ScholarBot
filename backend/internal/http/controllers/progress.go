package controllers

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/modules/catalog"
)

// ProgressController serves the calling student's own lesson progress.
type ProgressController struct {
	Base
	progress catalog.ProgressService
}

// NewProgressController builds the progress controller.
func NewProgressController(base Base, progress catalog.ProgressService) *ProgressController {
	return &ProgressController{Base: base, progress: progress}
}

// Summary returns progress across the student's grade, or every lesson when no grade is set.
func (h *ProgressController) Summary(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	user, err := h.deps.Identity.GetByID(c.Request.Context(), actor.UserID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	summary, err := h.progress.Summary(c.Request.Context(), actor.UserID, user.GradeID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	resources.OK(c, resources.ToProgressSummaryResource(summary))
}

// Open records that the student is reading a lesson.
func (h *ProgressController) Open(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	lessonID, err := pathID(c, "lessonId")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	if err := h.progress.OpenLesson(c.Request.Context(), actor.UserID, lessonID); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// Complete marks a lesson done; repeating it is safe.
func (h *ProgressController) Complete(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	lessonID, err := pathID(c, "lessonId")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	row, err := h.progress.CompleteLesson(c.Request.Context(), actor.UserID, lessonID)
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToLessonProgressResource(*row))
}
