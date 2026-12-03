// Package worker registers and implements the background job handlers.
//
// Each handler takes ids from the payload (never full objects), re-reads current
// state, and is safe to run twice: at-least-once delivery means a crash between
// the work and the acknowledgement must not corrupt data.
package worker

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/Jame2026/ScholarBot/internal/app"
	"github.com/Jame2026/ScholarBot/internal/modules/ai"
	"github.com/Jame2026/ScholarBot/internal/modules/ingestion"
	"github.com/Jame2026/ScholarBot/internal/platform/queue"
	"github.com/Jame2026/ScholarBot/internal/support/khmer"
)

// Handlers wires job names to handler functions.
type Handlers struct {
	container *app.Container
	log       *slog.Logger
	names     []string
}

// New builds the handler registry.
func New(container *app.Container) *Handlers {
	log := container.Log
	if log == nil {
		log = slog.Default()
	}
	return &Handlers{container: container, log: log}
}

// Names lists the registered job names, for startup logging.
func (h *Handlers) Names() []string { return h.names }

// Register binds every handler to the queue. Registering is explicit so the set
// of jobs a worker can run is auditable in one file.
func (h *Handlers) Register(q queue.Queue) error {
	registrations := []struct {
		name    string
		handler queue.Handler
	}{
		{queue.JobPaymentWebhook, h.processPaymentWebhook},
		{queue.JobTutorAnswer, h.answerTutorQuestion},
		{queue.JobEmbedLesson, h.embedLesson},
		{queue.JobNotificationSend, h.sendNotification},
		{queue.JobIngestionRun, h.runIngestion},
		{queue.JobChannelSync, h.syncChannelMembers},
		{queue.JobChannelPostDispatch, h.dispatchChannelPost},
		{queue.JobSubscriptionExpiry, h.expireSubscriptions},
	}

	for _, registration := range registrations {
		if err := q.Register(registration.name, registration.handler); err != nil {
			return fmt.Errorf("worker: register %s: %w", registration.name, err)
		}
		h.names = append(h.names, registration.name)
	}
	return nil
}

// processPaymentWebhook applies a persisted gateway callback. The payload carries
// only the webhook row id; the row already holds the verified raw payload.
func (h *Handlers) processPaymentWebhook(ctx context.Context, job queue.Job) error {
	var payload struct {
		WebhookEventID int64 `json:"webhook_event_id"`
	}
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.WebhookEventID == 0 {
		return fmt.Errorf("worker: payment webhook job has no webhook_event_id")
	}
	return h.container.Payments.ProcessWebhookEvent(ctx, payload.WebhookEventID)
}

// answerTutorQuestion generates an answer and sends it to the student. The bot
// webhook returned long ago; this is where the model call happens.
func (h *Handlers) answerTutorQuestion(ctx context.Context, job queue.Job) error {
	var payload struct {
		UserID   int64  `json:"user_id"`
		Question string `json:"question"`
		GradeID  *int64 `json:"grade_id"`
	}
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.UserID == 0 || payload.Question == "" {
		return fmt.Errorf("worker: tutor answer job is missing user or question")
	}

	answer, err := h.container.AI.Ask(ctx, ai.AskInput{
		UserID:   payload.UserID,
		Question: payload.Question,
		Channel:  ai.ChannelTelegram,
		GradeID:  payload.GradeID,
	})
	if err != nil {
		return err
	}

	// Deliver the answer to the student's Telegram chat. Without a configured bot
	// (local development) the answer stays in the conversation only.
	if h.container.TelegramBot == nil {
		return nil
	}
	account, accountErr := h.container.Identity.GetTelegramAccount(ctx, payload.UserID)
	if accountErr != nil || account == nil || account.ChatID == 0 {
		return nil
	}

	body := answer.Content
	if footer := sourceFooter(answer.Sources); footer != "" {
		body += "\n\n" + footer
	}
	for _, chunk := range telegramMessageParts(body) {
		if _, sendErr := h.container.TelegramBot.SendMessage(ctx, account.ChatID, chunk); sendErr != nil {
			return sendErr
		}
	}
	return nil
}

// embedLesson rebuilds a lesson's chunks and embeds them. Unchanged chunks are
// not re-embedded because the ingestion pipeline only enqueues changed lessons.
func (h *Handlers) embedLesson(ctx context.Context, job queue.Job) error {
	var payload struct {
		LessonID int64 `json:"lesson_id"`
	}
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.LessonID == 0 {
		return fmt.Errorf("worker: embed lesson job has no lesson_id")
	}
	chunks, err := h.container.EmbedLesson(ctx, payload.LessonID)
	if err != nil {
		return err
	}
	h.log.InfoContext(ctx, "worker: embedded lesson",
		slog.Int64("lesson_id", payload.LessonID),
		slog.Int("chunks", chunks),
	)
	return nil
}

// sendNotification delivers one outbox row, applying retry/backoff.
func (h *Handlers) sendNotification(ctx context.Context, job queue.Job) error {
	var payload struct {
		OutboxID int64 `json:"outbox_id"`
	}
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.OutboxID == 0 {
		return fmt.Errorf("worker: notification job has no outbox_id")
	}
	return h.container.Notifications.DispatchOne(ctx, payload.OutboxID)
}

// runIngestion executes an ingestion pass against the configured sources.
func (h *Handlers) runIngestion(ctx context.Context, job queue.Job) error {
	var payload struct {
		GradeCode    string `json:"grade_code"`
		SubjectCode  string `json:"subject_code"`
		AcademicYear string `json:"academic_year"`
		SourceDir    string `json:"source_dir"`
	}
	if err := job.Decode(&payload); err != nil {
		return err
	}
	result, err := h.container.Ingestion.Run(ctx, ingestion.RunInput{
		GradeCode:    payload.GradeCode,
		SubjectCode:  payload.SubjectCode,
		AcademicYear: payload.AcademicYear,
		SourceDir:    payload.SourceDir,
	})
	if err != nil {
		return err
	}
	h.log.InfoContext(ctx, "worker: ingestion finished",
		slog.Int64("run_id", result.RunID),
		slog.String("status", result.Status),
		slog.Int("created", result.Created),
		slog.Int("updated", result.Updated),
		slog.Int("unchanged", result.Unchanged),
		slog.Int("skipped", result.Skipped),
	)
	return nil
}

// syncChannelMembers removes students whose entitlement lapsed from the
// subscribers-only channel and re-invites eligible ones.
func (h *Handlers) syncChannelMembers(ctx context.Context, _ queue.Job) error {
	return h.container.SyncChannelMembers(ctx)
}

// dispatchChannelPost sends one scheduled broadcast post.
func (h *Handlers) dispatchChannelPost(ctx context.Context, job queue.Job) error {
	var payload struct {
		PostID int64 `json:"post_id"`
	}
	if err := job.Decode(&payload); err != nil {
		return err
	}
	if payload.PostID == 0 {
		return fmt.Errorf("worker: channel post job has no post_id")
	}
	return h.container.DispatchChannelPost(ctx, payload.PostID)
}

// expireSubscriptions runs the subscription expiry sweep.
func (h *Handlers) expireSubscriptions(ctx context.Context, _ queue.Job) error {
	affected, err := h.container.Billing.RunExpirySweep(ctx, 200)
	if err != nil {
		return err
	}
	h.log.InfoContext(ctx, "worker: expired subscriptions", slog.Int("count", affected))
	return nil
}

// sourceFooter renders the lesson titles an answer was grounded in.
func sourceFooter(sources []ai.Source) string {
	if len(sources) == 0 {
		return ""
	}
	footer := "📚 មេរៀនដែលពាក់ព័ន្ធ៖"
	for _, source := range sources {
		footer += "\n• " + khmer.EscapeHTML(source.LessonTitle)
	}
	return footer
}

// telegramMessageParts splits a message for Telegram's limit without cutting a
// Khmer cluster.
func telegramMessageParts(body string) []string {
	const telegramLimit = 4000
	if khmer.CountGraphemes(body) <= telegramLimit {
		return []string{body}
	}
	return khmer.Chunk(body, 1800, 60)
}
