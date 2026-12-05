package controllers

import (
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/Jame2026/ScholarBot/internal/http/requests"
	"github.com/Jame2026/ScholarBot/internal/http/resources"
	"github.com/Jame2026/ScholarBot/internal/kernel/apperrors"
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
	body, ok := bind[requests.AskTutorRequest](c)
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
		resources.Fail(c, h.deps.Log, err)
		return
	}
	c.Header("Cache-Control", "no-store")
	resources.OK(c, resources.ToAnswerResource(answer))
}

// Stream answers a question over Server-Sent Events. The frontend proxies this
// through its own Route Handler so the bearer token never reaches a third party.
//
// The answer is produced in one generation call; SSE carries the final text plus
// the sources and quota events so the UI can render progressively without
// changing the provider contract.
func (h *TutorController) Stream(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	body, ok := bind[requests.AskTutorRequest](c)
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
		// An error must still be delivered as an SSE event so the client can show a
		// localized message instead of a hung stream.
		appErr := apperrors.From(err)
		writeEvent(c, flusher, canFlush, resources.StreamEvent{
			Type: resources.StreamEventError,
			Code: string(appErr.Code),
			Data: appErr.Details,
		})
		return
	}

	resource := resources.ToAnswerResource(answer)
	writeEvent(c, flusher, canFlush, resources.StreamEvent{Type: resources.StreamEventSources, Data: resource.Sources})
	writeEvent(c, flusher, canFlush, resources.StreamEvent{Type: resources.StreamEventQuota, Data: resource.Quota})
	writeEvent(c, flusher, canFlush, resources.StreamEvent{Type: resources.StreamEventDelta, Content: resource.Content})
	writeEvent(c, flusher, canFlush, resources.StreamEvent{Type: resources.StreamEventDone, Data: map[string]any{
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
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.OK(c, resources.ToUsageResource(usage))
}

// Feedback records a thumbs up/down on an answer.
func (h *TutorController) Feedback(c *gin.Context) {
	actor, ok := h.actor(c)
	if !ok {
		return
	}
	messageID, err := pathID(c, "messageId")
	if err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	body, ok := bind[requests.FeedbackRequest](c)
	if !ok {
		return
	}
	if err := h.tutor.SubmitFeedback(c.Request.Context(), actor.UserID, messageID, body.Rating, body.Comment); err != nil {
		resources.Fail(c, h.deps.Log, err)
		return
	}
	resources.NoContent(c)
}

// writeEvent encodes one SSE frame and flushes it.
func writeEvent(c *gin.Context, flusher http.Flusher, canFlush bool, event resources.StreamEvent) {
	payload, err := json.Marshal(event)
	if err != nil {
		return
	}
	fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", event.Type, payload)
	if canFlush {
		flusher.Flush()
	}
}
