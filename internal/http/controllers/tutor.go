package controllers

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/apperrors"
	"github.com/Jame2026/ScholarBot/internal/http/httpx"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
)

// TutorController serves the AI tutor chat.
type TutorController struct {
	Base
	tutor ai.Service
}

// NewTutorController builds the tutor controller.
func NewTutorController(base Base, tutor ai.Service) *TutorController {
	return &TutorController{Base: base, tutor: tutor}
}

// Ask answers a question synchronously and returns sources plus remaining quota.
func (h *TutorController) Ask(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	body, ok := bind[askTutorBody](c)
	if !ok {
		return
	}

	answer, err := h.tutor.Ask(c.Request.Context(), ai.AskInput{
		UserID:    actor.UserID,
		Question:  body.Question,
		Channel:   ai.ChannelWeb,
		GradeID:   body.GradeID,
		SubjectID: body.SubjectID,
	})
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "no-store")
	httpx.OK(c, ai.ToAnswerResource(answer))
}

// Stream answers a question over Server-Sent Events. The frontend proxies this
// through its own Route Handler so the bearer token never reaches a third party.
//
// The answer itself is produced in one generation call; SSE carries the final
// text plus the sources and quota events so the UI can render progressively
// without changing the provider contract.
func (h *TutorController) Stream(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	body, ok := bind[askTutorBody](c)
	if !ok {
		return
	}

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	flusher, canFlush := c.Writer.(http.Flusher)

	answer, err := h.tutor.Ask(c.Request.Context(), ai.AskInput{
		UserID:    actor.UserID,
		Question:  body.Question,
		Channel:   ai.ChannelWeb,
		GradeID:   body.GradeID,
		SubjectID: body.SubjectID,
	})
	if err != nil {
		// An error must still be delivered as an SSE event so the client can show
		// a localized message instead of a hung stream.
		appErr := apperrors.From(err)
		writeEvent(c, flusher, canFlush, ai.StreamEvent{
			Type: ai.StreamEventError,
			Code: string(appErr.Code),
			Data: appErr.Details,
		})
		return
	}

	resource := ai.ToAnswerResource(answer)
	writeEvent(c, flusher, canFlush, ai.StreamEvent{Type: ai.StreamEventSources, Data: resource.Sources})
	writeEvent(c, flusher, canFlush, ai.StreamEvent{Type: ai.StreamEventQuota, Data: resource.Quota})
	writeEvent(c, flusher, canFlush, ai.StreamEvent{Type: ai.StreamEventDelta, Content: resource.Content})
	writeEvent(c, flusher, canFlush, ai.StreamEvent{Type: ai.StreamEventDone, Data: map[string]any{
		"conversation_id": resource.ConversationID,
		"message_id":      resource.MessageID,
		"refused":         resource.Refused,
		"degraded":        resource.Degraded,
	}})
}

// Usage returns the student's remaining daily quota.
func (h *TutorController) Usage(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	usage, err := h.tutor.Usage(c.Request.Context(), actor.UserID)
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.OK(c, ai.UsageResource{
		Key:       ai.QuotaKeyAIQuestions,
		Limit:     usage.Limit,
		Used:      usage.Used,
		Remaining: usage.Remaining,
	})
}

// Feedback records a thumbs up/down on an answer.
func (h *TutorController) Feedback(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	messageID, err := pathID(c, "messageId")
	if err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	body, ok := bind[feedbackBody](c)
	if !ok {
		return
	}
	if err := h.tutor.SubmitFeedback(c.Request.Context(), actor.UserID, messageID, body.Rating, body.Comment); err != nil {
		httpx.Fail(c, h.deps.Log, err)
		return
	}
	httpx.NoContent(c)
}

// writeEvent encodes one SSE frame and flushes it.
func writeEvent(c *gin.Context, flusher http.Flusher, canFlush bool, event ai.StreamEvent) {
	payload, err := json.Marshal(event)
	if err != nil {
		return
	}
	fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event.Type, payload)
	if canFlush {
		flusher.Flush()
	}
}

// askTutorBody is the validated tutor payload.
type askTutorBody struct {
	Question  string `json:"question"`
	GradeID   *int64 `json:"grade_id"`
	SubjectID *int64 `json:"subject_id"`
}

// Validate checks the tutor payload.
func (b *askTutorBody) Validate() error {
	if len(b.Question) == 0 || len(b.Question) > 4096 {
		return apperrors.Validation("question must be between 1 and 4096 characters").
			WithDetail("question", "invalid")
	}
	return nil
}

// feedbackBody is the validated feedback payload.
type feedbackBody struct {
	Rating  string `json:"rating"`
	Comment string `json:"comment"`
}

// Validate checks the feedback payload.
func (b *feedbackBody) Validate() error {
	problems := map[string]string{}
	if b.Rating != "up" && b.Rating != "down" {
		problems["rating"] = "must be up or down"
	}
	if len(b.Comment) > 1000 {
		problems["comment"] = "comment is too long"
	}
	if len(problems) == 0 {
		return nil
	}
	details := make(map[string]any, len(problems))
	for field, message := range problems {
		details[field] = message
	}
	return apperrors.Validation("request validation failed").WithDetails(details)
}
