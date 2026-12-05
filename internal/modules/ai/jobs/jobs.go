// Package jobs registers the ai module's background handlers.
//
// Job handlers live in the module that owns the work (ARCHITECTURE.md §5 lists
// `jobs/` as part of a module), so the worker process is a thin composition of
// these registrations rather than a second place where business logic lives.
package jobs

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
)

// AnswerPayload is the tutor-answer job payload: ids and the question only.
type AnswerPayload struct {
	UserID   int64  `json:"user_id"`
	Question string `json:"question"`
	GradeID  *int64 `json:"grade_id,omitempty"`
}

// AnswerHandler answers a queued student question in the worker.
//
// The bot webhook returned long ago; this is where the model call happens, which
// is what keeps webhook latency independent of model latency
// (ARCHITECTURE.md §9).
type AnswerHandler struct {
	Tutor ai.Service
}

// Register binds the ai jobs to the queue.
func (h AnswerHandler) Register(q queue.Queue) error {
	if err := q.Register(queue.JobTutorAnswer, h.HandleAnswer); err != nil {
		return fmt.Errorf("ai jobs: register tutor answer: %w", err)
	}
	return nil
}

// HandleAnswer generates an answer for a queued question.
func (h AnswerHandler) HandleAnswer(ctx context.Context, job queue.Job) error {
	var payload AnswerPayload
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.UserID == 0 || payload.Question == "" {
		return fmt.Errorf("ai jobs: tutor answer job is missing user or question")
	}
	_, err := h.Tutor.Ask(ctx, ai.AskInput{
		UserID:   payload.UserID,
		Question: payload.Question,
		Channel:  ai.ChannelTelegram,
		GradeID:  payload.GradeID,
	})
	return err
}

// EmbedPayload is the lesson-embedding job payload.
type EmbedPayload struct {
	LessonID int64 `json:"lesson_id"`
}

// EmbedHandler rebuilds a lesson's chunks and vectors.
type EmbedHandler struct {
	Tutor  ai.Service
	Logger *slog.Logger
}

// Register binds the embedding job to the queue.
func (h EmbedHandler) Register(q queue.Queue) error {
	if err := q.Register(queue.JobEmbedLesson, h.HandleEmbed); err != nil {
		return fmt.Errorf("ai jobs: register embed lesson: %w", err)
	}
	return nil
}

// HandleEmbed embeds one lesson. It is safe to re-run: the service replaces the
// lesson's chunks rather than appending.
func (h EmbedHandler) HandleEmbed(ctx context.Context, job queue.Job) error {
	var payload EmbedPayload
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.LessonID == 0 {
		return fmt.Errorf("ai jobs: embed lesson job has no lesson_id")
	}
	chunks, err := h.Tutor.EmbedLesson(ctx, payload.LessonID)
	if err != nil {
		return err
	}
	if h.Logger != nil {
		h.Logger.InfoContext(ctx, "ai jobs: embedded lesson",
			slog.Int64("lesson_id", payload.LessonID),
			slog.Int("chunks", chunks),
		)
	}
	return nil
}

// ensure context stays referenced by the handler signatures above.
var _ context.Context = nil
